// APS improved-dynamics operator, gr-qc/0607039, equations (32)-(35).
// Positive orientation sector v = 2 + 4n. Units: 12*pi*G = 1.
export const LQC_SCHEMA = 'qc-diffusion-code/isotropic-lqc-walk-v1';
export const DEFAULT_LQC_CONFIG = Object.freeze({ seed: 20261120, population: 4000, sites: 96, initialIndex: 4, profile: 'point', width: 2, finalTime: 0.5, intervals: 60, secondIndex: 12, secondWidth: 2, mixtureWeight: 0.5, rangeStart: 2, rangeEnd: 0, customState: '2, 1, 0\n6, 1, 1.5707963267948966' });

export function validateConfig(input = {}) {
  const config = { ...DEFAULT_LQC_CONFIG, ...input };
  for (const [key, min] of [['seed', 0], ['population', 1], ['sites', 2], ['intervals', 1]]) {
    if (!Number.isSafeInteger(config[key]) || config[key] < min) throw new Error(`${key} must be a safe whole number greater than or equal to ${min}.`);
  }
  if (!Number.isSafeInteger(volumeAt(config.sites - 1))) throw new Error('The selected volume range exceeds JavaScript’s exact integer range.');
  if (!Number.isSafeInteger(config.initialIndex) || config.initialIndex < 0 || config.initialIndex >= config.sites) throw new Error('The initial site must lie inside the volume range.');
  if (!Number.isFinite(config.finalTime) || config.finalTime <= 0) throw new Error('Walk duration must be a finite number greater than zero.');
  if (!Number.isFinite(config.width) || config.width <= 0) throw new Error('Profile width must be a finite number greater than zero.');
  if (!['point', 'gaussian', 'log-gaussian', 'uniform', 'two-gaussian', 'exponential', 'custom'].includes(config.profile)) throw new Error('Choose a supported initial profile.');
  if (config.profile === 'two-gaussian') {
    if (!Number.isSafeInteger(config.secondIndex) || config.secondIndex < 0 || config.secondIndex >= config.sites) throw new Error('The second packet center must lie on the selected lattice.');
    if (!Number.isFinite(config.secondWidth) || config.secondWidth <= 0) throw new Error('The second packet width must be positive.');
    if (!Number.isFinite(config.mixtureWeight) || config.mixtureWeight < 0 || config.mixtureWeight > 1) throw new Error('The second packet weight must be between 0 and 1.');
  }
  if (config.profile === 'uniform') {
    const end = config.rangeEnd === 0 ? volumeAt(config.sites-1) : config.rangeEnd;
    if (![config.rangeStart,end].every(v=>Number.isSafeInteger(v) && v>=2 && (v-2)%4===0 && v<=volumeAt(config.sites-1)) || end < config.rangeStart) throw new Error('Uniform range endpoints must be ordered volume states inside the lattice. Use 0 for the automatic upper endpoint.');
  }
  return config;
}

export function volumeAt(index) { return 2 + 4 * index; }

export function apsRates(v) {
  if (!Number.isFinite(v) || v < 2) throw new Error('This implementation uses the positive sector v >= 2.');
  // Rationalizing the cube-root difference avoids subtractive cancellation.
  const a = Math.cbrt(v + 1), b = Math.cbrt(v - 1);
  const difference = 2 / (a * a + a * b + b * b);
  const weight = (27 / 8) * v * difference ** 3; // B(v)/K
  return { up: (v + 2) / (16 * weight), down: (v - 2) / (16 * weight), weight };
}

export function makeLattice(sites) {
  if (!Number.isSafeInteger(sites) || sites < 2) throw new Error('Choose at least two whole-number volume sites.');
  if (!Number.isSafeInteger(volumeAt(sites - 1))) throw new Error('The selected volume range exceeds JavaScript’s exact integer range.');
  return Array.from({ length: sites }, (_, index) => {
    const v = volumeAt(index), rates = apsRates(v);
    // The upper missing edge is a finite-domain approximation; the lower zero is intrinsic to this sector.
    return { v, ...rates, up: index === sites - 1 ? 0 : rates.up };
  });
}

// Custom rows specify arbitrary nonnegative probability weights and optional phases.
// CSV: v, weight, phaseRadians. JSON: [[v,weight,phase], ...] or objects.
export function customInitialState(config) {
  const weights = new Array(config.sites).fill(0), phases = new Array(config.sites).fill(0), seen = new Set();
  if (typeof config.customState !== 'string' || !config.customState.trim()) throw new Error('Enter at least one custom volume row.');
  const text = config.customState.trim();
  let rows;
  if (text.startsWith('[')) {
    try { rows = JSON.parse(text); } catch { throw new Error('Custom state JSON must be a valid array of rows.'); }
    if (!Array.isArray(rows)) throw new Error('Custom state JSON must be an array.');
  } else {
    rows = text.split(/\r?\n/).map(line=>line.replace(/#.*/, '').trim()).filter(Boolean);
    if (/^(v|volume)[,\s]/i.test(rows[0] ?? '')) rows.shift();
    rows = rows.map(line=>line.split(/[,;\s]+/));
  }
  rows.forEach((row, i) => {
    const values = Array.isArray(row) ? row : row && typeof row === 'object' ? [row.v, row.probability ?? row.weight, row.phase ?? 0] : [];
    if (values.length < 2 || values.length > 3 || values.some(value=>value === '' || value === null || value === undefined)) throw new Error(`Custom row ${i+1}: use volume, probability weight, optional phase.`);
    const [v, weight, phase=0] = values.map(Number), index = (v-2)/4;
    if (!Number.isSafeInteger(index) || index<0 || index>=config.sites) throw new Error(`Custom row ${i+1}: volume must be 2, 6, 10, … inside the lattice.`);
    if (!Number.isFinite(weight) || weight<0 || !Number.isFinite(phase)) throw new Error(`Custom row ${i+1}: weights must be nonnegative and phases finite.`);
    if (seen.has(index)) throw new Error(`Custom row ${i+1}: duplicate volume ${v}. Combine it into one row.`);
    seen.add(index); weights[index]=weight; phases[index]=phase;
  });
  return {weights, phases};
}

export function initialPhases(config) {
  const c = validateConfig(config);
  return c.profile === 'custom' ? customInitialState(c).phases : new Array(c.sites).fill(0);
}

export function initialProbabilities(config) {
  const c = validateConfig(config), center = volumeAt(c.initialIndex);
  const gaussian = (index, width) => {
    const values = Array.from({length:c.sites},(_,i)=>Math.exp(-0.5*((i-index)/width)**2));
    const sum = values.reduce((a,b)=>a+b,0);
    return values.map(v=>v/sum);
  };
  let values;
  switch(c.profile) {
    case 'custom': values=customInitialState(c).weights; break;
    case 'gaussian': values=gaussian(c.initialIndex,c.width); break;
    case 'two-gaussian': {
      const first=gaussian(c.initialIndex,c.width), second=gaussian(c.secondIndex,c.secondWidth);
      values=first.map((p,i)=>(1-c.mixtureWeight)*p+c.mixtureWeight*second[i]); break;
    }
    case 'log-gaussian': values=Array.from({length:c.sites},(_,i)=>Math.exp(-0.5*(Math.log(volumeAt(i)/center)/c.width)**2)/volumeAt(i)); break;
    case 'uniform': values=Array.from({length:c.sites},(_,i)=>Number(volumeAt(i)>=c.rangeStart && volumeAt(i)<=(c.rangeEnd||volumeAt(c.sites-1)))); break;
    case 'exponential': values=Array.from({length:c.sites},(_,i)=>Math.exp(-Math.abs(i-c.initialIndex)/c.width)); break;
    default: values=Array.from({length:c.sites},(_,i)=>Number(i===c.initialIndex));
  }
  // Scale first to avoid overflow when custom weights have a large common factor.
  const maximum = values.reduce((max,value)=>Math.max(max,value),0);
  if (!(maximum>0) || !Number.isFinite(maximum)) throw new Error('Initial probability weights must contain finite positive mass.');
  const scaled=values.map(value=>value/maximum), mass=scaled.reduce((a,b)=>a+b,0);
  return scaled.map(value=>value/mass);
}

export function forwardGenerator(probabilities, lattice) {
  const result = new Float64Array(lattice.length);
  for (let i = 0; i < lattice.length; i++) {
    const { up, down } = lattice[i];
    result[i] -= (up + down) * probabilities[i];
    if (i + 1 < lattice.length) result[i + 1] += up * probabilities[i];
    if (i > 0) result[i - 1] += down * probabilities[i];
  }
  return result;
}

// Sparse matrix exponential by uniformization: exp(dt Q^T) p.
// Each substep is a Poisson mixture of a stochastic matrix, with an explicit tail bound.
export function propagateReference(initial, lattice, duration, maxPoissonMean = 6) {
  if (!Number.isFinite(duration) || duration < 0) throw new Error('Reference duration must be nonnegative.');
  if (!(Number.isFinite(maxPoissonMean) && maxPoissonMean > 0)) throw new Error('Poisson substep mean must be finite and positive.');
  const rate = lattice.reduce((maximum, site) => Math.max(maximum, site.up + site.down), 0);
  let probability = Float64Array.from(initial), tailBound = 0;
  if (!rate || !duration) return { probabilities: Array.from(probability), tailBound };
  const requestedSteps = rate * duration / maxPoissonMean;
  if (!Number.isFinite(requestedSteps) || requestedSteps > Number.MAX_SAFE_INTEGER) throw new Error('This duration and volume range exceed the numeric resolution of the reference calculation.');
  const steps = Math.max(1, Math.ceil(requestedSteps)), mu = rate * duration / steps;
  for (let step = 0; step < steps; step++) {
    let term = probability.slice(), poisson = Math.exp(-mu), k = 0;
    const sum = Float64Array.from(term, value => value * poisson);
    while (true) {
      const nextWeight = poisson * mu / (k + 1);
      if (k + 2 > mu) {
        const remainder = nextWeight / (1 - mu / (k + 2));
        if (remainder < 2e-15) { tailBound += remainder; break; }
      }
      const next = new Float64Array(term.length);
      for (let i = 0; i < term.length; i++) {
        const { up, down } = lattice[i];
        next[i] += term[i] * Math.max(0, 1 - (up + down) / rate);
        if (i > 0) next[i - 1] += term[i] * down / rate;
        if (i + 1 < term.length) next[i + 1] += term[i] * up / rate;
      }
      term = next; poisson = nextWeight; k++;
      for (let i = 0; i < sum.length; i++) sum[i] += poisson * term[i];
    }
    probability = sum;
  }
  return { probabilities: Array.from(probability), tailBound };
}

function seededRandom(seed) {
  const seedBits = BigInt(seed);
  let state = Number((seedBits ^ (seedBits >> 32n)) & 0xffffffffn) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function probabilitySummary(probability, lattice) {
  let mass = 0, mean = 0, second = 0;
  for (let i = 0; i < probability.length; i++) {
    mass += probability[i]; mean += probability[i] * lattice[i].v;
    second += probability[i] * lattice[i].v ** 2;
  }
  return { mass, mean, standardDeviation: Math.sqrt(Math.max(0, second - mean ** 2)) };
}

export function runLqcWalk(input = {}, onProgress = () => {}) {
  const started = performance.now(), config = validateConfig(input), lattice = makeLattice(config.sites);
  const initial = initialProbabilities(config), times = Array.from({ length: config.intervals + 1 }, (_, i) => config.finalTime * i / config.intervals);
  const reference = [initial];
  let referenceTailBound = 0;
  for (let i = 1; i < times.length; i++) {
    const next = propagateReference(reference[i - 1], lattice, times[i] - times[i - 1]);
    reference.push(next.probabilities); referenceTailBound += next.tailBound;
    if (i % 10 === 0) onProgress({ phase: 'reference', fraction: 0.25 * i / config.intervals });
  }
  const counts = times.map(() => new Float64Array(config.sites));
  const paths = Array.from({ length: Math.min(8, config.population) }, () => []);
  const firstPathEvents = [], upperHits = new Float64Array(times.length);
  const random = seededRandom(config.seed), cumulative = [];
  let cumulativeMass = 0, totalJumps = 0;
  for (const value of initial) { cumulativeMass += value; cumulative.push(cumulativeMass); }
  const drawWaiting = site => -Math.log(1 - random()) / (site.up + site.down);
  for (let walker = 0; walker < config.population; walker++) {
    const target = random();
    let index = cumulative.findIndex(value => value > target);
    if (index < 0) index = config.sites - 1;
    let reachedUpper = index === config.sites - 1;
    let eventTime = drawWaiting(lattice[index]);
    if (walker === 0) firstPathEvents.push({ time: 0, v: lattice[index].v });
    for (let frame = 0; frame < times.length; frame++) {
      while (eventTime <= times[frame]) {
        const site = lattice[index];
        index += random() < site.up / (site.up + site.down) ? 1 : -1;
        reachedUpper ||= index === config.sites - 1;
        if (walker === 0) firstPathEvents.push({ time: eventTime, v: lattice[index].v });
        eventTime += drawWaiting(lattice[index]);
        totalJumps++;
        if (totalJumps % 65536 === 0) onProgress({ phase: 'walkers', fraction: 0.25 + 0.75 * walker / config.population, events: totalJumps });
      }
      counts[frame][index]++;
      if (reachedUpper) upperHits[frame]++;
      if (walker < paths.length) paths[walker].push({ time: times[frame], v: lattice[index].v });
    }
    if ((walker + 1) % 250 === 0 || walker + 1 === config.population) onProgress({ phase: 'walkers', fraction: 0.25 + 0.75 * (walker + 1) / config.population, events: totalJumps });
  }
  const frames = times.map((time, i) => {
    const probability = Array.from(counts[i], count => count / config.population);
    const summary = probabilitySummary(probability, lattice), ref = probabilitySummary(reference[i], lattice);
    return { time, probability, reference: reference[i], ...summary, referenceMean: ref.mean, referenceStandardDeviation: ref.standardDeviation, referenceMass: ref.mass,
      l1: probability.reduce((error, value, index) => error + Math.abs(value - reference[i][index]), 0),
      // For independent endpoint samples the expected squared L2 histogram error is exact.
      expectedL2: Math.sqrt(reference[i].reduce((sum, value) => sum + value * (1 - value), 0) / config.population),
      l2: Math.sqrt(probability.reduce((sum, value, index) => sum + (value - reference[i][index]) ** 2, 0)),
      upperHitFraction: upperHits[i] / config.population, referenceUpperMass: reference[i].at(-1) };
  });
  return { schema: LQC_SCHEMA, config, units: { volume: 'V/V_* = v', time: 'auxiliary tau; 12*pi*G=1' },
    source: 'https://arxiv.org/abs/gr-qc/0607039', sector: 'v=2+4n, n>=0; positive triad orientation', upperBoundary: 'upper link removed (reflecting finite truncation)',
    lattice, frames, paths, firstPathEvents, totalJumps, referenceTailBound,
    referenceMassError: frames.reduce((maximum, frame) => Math.max(maximum, Math.abs(frame.referenceMass - 1)), 0), elapsedMs: performance.now() - started };
}
