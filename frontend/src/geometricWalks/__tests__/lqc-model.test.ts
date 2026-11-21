import { describe, expect, it } from 'vitest';
import { apsRates, initialProbabilities, makeLattice, propagateReference, runLqcWalk, validateConfig } from '../lqc-model.mjs';

function publishedRates(v: number) {
  const K = 2 * Math.sqrt(2) / (3 * Math.sqrt(3 * Math.sqrt(3)));
  const G = 1 / (12 * Math.PI);
  const B = (27 / 8) * K * v * Math.abs(Math.cbrt(v + 1) - Math.cbrt(v - 1)) ** 3;
  const C = (x: number) => (3 * Math.PI * K * G / 8) * Math.abs(x + 2) * Math.abs(Math.abs(x + 1) - Math.abs(x + 3));
  return { up: C(v) / B, down: C(v - 4) / B };
}

describe('isotropic LQC jump process', () => {
  it('matches the published APS rates and their lower endpoint', () => {
    for (const v of [2, 6, 18, 74, 382]) {
      const rates = apsRates(v), source = publishedRates(v);
      expect(rates.up / source.up).toBeCloseTo(1, 11);
      if (v > 2) expect(rates.down / source.down).toBeCloseTo(1, 11);
      else expect(rates.down).toBe(0);
    }
  });
  it('preserves detailed balance and removes only the upper outward link', () => {
    const lattice = makeLattice(32);
    expect(lattice[0].down).toBe(0);
    expect(lattice.at(-1)!.up).toBe(0);
    for (let i = 0; i < lattice.length - 1; i++) {
      expect(lattice[i].weight * lattice[i].up).toBeCloseTo(lattice[i + 1].weight * lattice[i + 1].down, 12);
      expect(lattice[i].up).toBeGreaterThan(0);
    }
  });
  it('agrees with an analytic two-state matrix exponential', () => {
    const lattice = makeLattice(2), a = lattice[0].up, b = lattice[1].down;
    for (const time of [0, 0.01, 0.3, 2]) {
      const result = propagateReference([1, 0], lattice, time);
      const p1 = a / (a + b) * (1 - Math.exp(-(a + b) * time));
      expect(result.probabilities[0]).toBeCloseTo(1 - p1, 12);
      expect(result.probabilities[1]).toBeCloseTo(p1, 12);
    }
  });
  it('keeps the reversible distribution stationary with nonnegative conserved mass', () => {
    const lattice = makeLattice(32), sum = lattice.reduce((s, site) => s + site.weight, 0);
    const initial = lattice.map(site => site.weight / sum);
    const result = propagateReference(initial, lattice, 0.5);
    expect(Math.abs(result.probabilities.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-11);
    result.probabilities.forEach((p, i) => { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeCloseTo(initial[i], 11); });
  });
  it('is stable under Poisson refinement and obeys the semigroup law', () => {
    const lattice = makeLattice(24), initial = initialProbabilities({ sites: 24, initialIndex: 3 });
    const full = propagateReference(initial, lattice, 0.4);
    const fine = propagateReference(initial, lattice, 0.4, 3);
    const first = propagateReference(initial, lattice, 0.15);
    const split = propagateReference(first.probabilities, lattice, 0.25);
    full.probabilities.forEach((p, i) => { expect(p).toBeCloseTo(fine.probabilities[i], 11); expect(p).toBeCloseTo(split.probabilities[i], 11); });
  });
  it('replays the same seed and is independent of output cadence', () => {
    const config = { sites: 24, initialIndex: 3, population: 1000, finalTime: 0.2, intervals: 10, seed: 174 };
    const a = runLqcWalk(config), b = runLqcWalk(config), c = runLqcWalk({ ...config, intervals: 20 });
    expect(a.frames).toEqual(b.frames);
    expect(a.firstPathEvents).toEqual(b.firstPathEvents);
    expect(a.firstPathEvents).toEqual(c.firstPathEvents);
    expect(a.frames.at(-1)!.probability).toEqual(c.frames.at(-1)!.probability);
    expect(a.totalJumps).toBe(c.totalJumps);
  });
  it('samples the analytic two-state distribution within its binomial uncertainty', () => {
    const run = runLqcWalk({ sites: 2, initialIndex: 0, population: 20000, finalTime: 1, intervals: 2, seed: 151 });
    const { probability, reference } = run.frames.at(-1)!;
    const standardError = Math.sqrt(reference[1] * (1 - reference[1]) / run.config.population);
    expect(Math.abs(probability[1] - reference[1])).toBeLessThan(6 * standardError);
    expect(run.frames.every(frame => Math.abs(frame.mass - 1) < 1e-14)).toBe(true);
  });
  it('records cutoff contact from the initial frame and only samples valid states', () => {
    const run = runLqcWalk({ sites: 8, initialIndex: 7, population: 1000, finalTime: 0.1, intervals: 4 });
    expect(run.frames[0].upperHitFraction).toBe(1);
    for (const frame of run.frames) expect(frame.probability.every(p => p >= 0)).toBe(true);
    for (const event of run.firstPathEvents) { expect(event.v).toBeGreaterThanOrEqual(2); expect(event.v).toBeLessThanOrEqual(30); expect((event.v - 2) % 4).toBe(0); }
  });
  it('rejects invalid configurations', () => {
    for (const config of [{ seed: -1 }, { population: 0 }, { sites: 1 }, { initialIndex: 200 }, { finalTime: NaN }, { finalTime: 0 }, { profile: 'unknown' }, { width: 0 }]) expect(() => validateConfig(config as never)).toThrow();
  });
});
