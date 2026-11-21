import { validateConfig, makeLattice, initialProbabilities, initialPhases, probabilitySummary } from './lqc-model.mjs';

// Implicit QL eigensolver for a real symmetric tridiagonal matrix.
// Eigenvectors are stored by rows; column j belongs to eigenvalue j.
export function diagonalizeTridiagonal(diagonal, offDiagonal, onProgress = () => {}) {
  const n = diagonal.length, d = Float64Array.from(diagonal), e = new Float64Array(n);
  e.set(offDiagonal);
  const vectors = Array.from({ length: n }, (_, i) => { const row = new Float64Array(n); row[i] = 1; return row; });
  for (let l = 0; l < n; l++) {
    let iterations = 0;
    while (true) {
      let m = l;
      while (m < n - 1 && Math.abs(e[m]) > Number.EPSILON * (Math.abs(d[m]) + Math.abs(d[m + 1]))) m++;
      if (m === l) break;
      if (++iterations > 100) throw new Error('The quantum eigensolver did not converge. Reduce the lattice size and retry.');
      let g = (d[l + 1] - d[l]) / (2 * e[l]);
      let r = Math.hypot(g, 1);
      g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
      let s = 1, c = 1, p = 0, restarted = false;
      for (let i = m - 1; i >= l; i--) {
        const f = s * e[i], b = c * e[i];
        r = Math.hypot(f, g); e[i + 1] = r;
        if (r === 0) { d[i + 1] -= p; e[m] = 0; restarted = true; break; }
        s = f / r; c = g / r;
        g = d[i + 1] - p;
        r = (d[i] - g) * s + 2 * c * b;
        p = s * r; d[i + 1] = g + p; g = c * r - b;
        for (let k = 0; k < n; k++) {
          const old = vectors[k][i + 1];
          vectors[k][i + 1] = s * vectors[k][i] + c * old;
          vectors[k][i] = c * vectors[k][i] - s * old;
        }
      }
      if (restarted) continue;
      d[l] -= p; e[l] = g; e[m] = 0;
    }
    if (l % 8 === 0) onProgress((l + 1) / n);
  }
  return { values: d, vectors };
}

export function runLqcQuantum(input, onProgress = () => {}) {
  const config = validateConfig(input);
  const { phiDuration = 1, phaseK = 4, phaseMode = 'log', phaseCurvature = 0 } = input;
  if (!Number.isFinite(phiDuration) || phiDuration <= 0) throw new Error('Scalar-field duration must be finite and positive.');
  if (!Number.isFinite(phaseK) || !Number.isFinite(phaseCurvature)) throw new Error('Phase coefficients must be finite.');
  if (!['none','log','linear','chirped'].includes(phaseMode)) throw new Error('Choose a supported phase profile.');
  const started = performance.now(), lattice = makeLattice(config.sites), n = lattice.length;
  const initialProbability = initialProbabilities(config);
  // χ = sqrt(B) Ψ is an orthonormal-basis amplitude. Its Born mass is |χ|².
  // A = sqrt(B) Θ / sqrt(B): diagonal r+ + r-, off-diagonal -sqrt(r+_i r-_{i+1}).
  const diagonal = lattice.map(site => site.up + site.down);
  const off = lattice.slice(0, -1).map((site, i) => -Math.sqrt(site.up * lattice[i + 1].down));
  const { values, vectors } = diagonalizeTridiagonal(diagonal, off, fraction => onProgress({ phase: 'spectrum', fraction: fraction * .6 }));
  const scale = Math.max(1, ...diagonal), tolerance = 128 * Number.EPSILON * n * scale;
  if (values.some(value => value < -tolerance)) throw new Error('The truncated LQC operator is not positive.');
  // This conservative finite operator has one exact zero mode (χ proportional to sqrt(B)).
  let zeroIndex = 0;
  for (let j = 1; j < n; j++) if (values[j] < values[zeroIndex]) zeroIndex = j;
  if (Math.abs(values[zeroIndex]) > tolerance) throw new Error('The finite operator lost its conservative zero mode.');
  values[zeroIndex] = 0;
  const frequencies = Array.from(values, value => Math.sqrt(Math.max(0, value)));
  const initialReal = new Float64Array(n), initialImaginary = new Float64Array(n);
  const center = lattice[config.initialIndex].v, phases = initialPhases(config);
  for (let i = 0; i < n; i++) {
    const coordinate = phaseMode === 'linear' ? i-config.initialIndex : Math.log(lattice[i].v/center);
    const phase = phases[i] + (phaseMode === 'none' ? 0 : phaseK*coordinate) + (phaseMode === 'chirped' ? phaseCurvature*coordinate**2 : 0);
    if (!Number.isFinite(phase)) throw new Error('Phase coefficients exceed numeric range on this lattice.');
    const magnitude = Math.sqrt(initialProbability[i]);
    initialReal[i] = magnitude * Math.cos(phase); initialImaginary[i] = magnitude * Math.sin(phase);
  }
  const modalReal = new Float64Array(n), modalImaginary = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    modalReal[j] += vectors[i][j] * initialReal[i]; modalImaginary[j] += vectors[i][j] * initialImaginary[i];
  }
  const frames = [];
  let maxNormError = 0, maxMomentumError = 0, maxEdgeProbability = 0;
  const momentumMean = frequencies.reduce((sum, omega, j) => sum + omega * (modalReal[j] ** 2 + modalImaginary[j] ** 2), 0);
  const momentumSecond = frequencies.reduce((sum, omega, j) => sum + omega ** 2 * (modalReal[j] ** 2 + modalImaginary[j] ** 2), 0);
  for (let step = 0; step <= config.intervals; step++) {
    const phi = phiDuration * step / config.intervals;
    const real = new Array(n).fill(0), imaginary = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      const angle = frequencies[j] * phi, c = Math.cos(angle), s = Math.sin(angle);
      const re = c * modalReal[j] - s * modalImaginary[j], im = s * modalReal[j] + c * modalImaginary[j];
      for (let i = 0; i < n; i++) { real[i] += vectors[i][j] * re; imaginary[i] += vectors[i][j] * im; }
    }
    const probability = real.map((re, i) => re * re + imaginary[i] ** 2);
    const summary = probabilitySummary(probability, lattice);
    maxNormError = Math.max(maxNormError, Math.abs(summary.mass - 1));
    // Check conserved p_phi from the reconstructed state, not only its stored modes.
    let momentum = 0;
    for (let j = 0; j < n; j++) {
      let re = 0, im = 0;
      for (let i = 0; i < n; i++) { re += vectors[i][j] * real[i]; im += vectors[i][j] * imaginary[i]; }
      momentum += frequencies[j] * (re * re + im * im);
    }
    maxMomentumError = Math.max(maxMomentumError, Math.abs(momentum - momentumMean));
    const edgeProbability = probability.slice(-Math.max(1, Math.ceil(n * .05))).reduce((a, b) => a + b, 0);
    maxEdgeProbability = Math.max(maxEdgeProbability, edgeProbability);
    frames.push({ phi, probability, real, imaginary, ...summary, momentumMean: momentum, edgeProbability });
    if (step % 4 === 0) onProgress({ phase: 'evolution', fraction: .6 + .4 * step / config.intervals });
  }
  return {
    schema: 'qc-diffusion-code/isotropic-lqc-quantum-v1', config: { ...config, phiDuration, phaseK, phaseMode, phaseCurvature },
    convention: '-i ∂φ χ = sqrt(A) χ; χ = sqrt(B) Ψ; 12πG = ħ = 1',
    upperBoundary: 'Outward edge removed in both classical and quantum operators; check cutoff convergence.',
    lattice, frames, frequencies, initialProbability, initialReal: Array.from(initialReal), initialImaginary: Array.from(initialImaginary),
    momentumMean, momentumStandardDeviation: Math.sqrt(Math.max(0, momentumSecond - momentumMean ** 2)),
    maxNormError, maxMomentumError, maxEdgeProbability, elapsedMs: performance.now() - started,
  };
}
