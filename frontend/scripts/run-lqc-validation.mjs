import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LQC_CONFIG, runLqcWalk } from '../src/geometricWalks/lqc-model.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const protocol = {
  version: 1, source: 'https://arxiv.org/abs/gr-qc/0607039', equations: '32–35',
  config: DEFAULT_LQC_CONFIG, populations: [1000, 4000, 16000],
  seeds: Array.from({ length: 8 }, (_, i) => 20261120 + i),
  interpretation: 'Finite-state Markov process derived from -Theta; auxiliary stochastic time; no identification with scalar-clock quantum evolution.',
  uncertainty: 'Eight independent seed-level runs per population; mean and Student-t 95% CI half-width (df=7). No acceptance threshold on the Monte Carlo error.',
};
const stats = values => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sampleVariance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return { mean, ci95: 2.364624251 * Math.sqrt(sampleVariance / values.length) };
};
const refinement = protocol.populations.map(population => {
  const seeds = protocol.seeds.map(seed => {
    const run = runLqcWalk({ ...DEFAULT_LQC_CONFIG, population, seed });
    const frame = run.frames.at(-1);
    return { seed, l1: frame.l1, l2: frame.l2, expectedL2: frame.expectedL2, meanVolume: frame.mean, referenceMeanVolume: frame.referenceMean,
      upperHitFraction: frame.upperHitFraction, referenceMassError: run.referenceMassError, totalJumps: run.totalJumps };
  });
  return { population, l1: stats(seeds.map(s => s.l1)), l2: stats(seeds.map(s => s.l2)), meanVolume: stats(seeds.map(s => s.meanVolume)), seeds };
});
const result = { schema: 'qc-diffusion-code/isotropic-lqc-validation-v1', protocol, refinement,
  sourceRecord: { generatedAt: new Date().toISOString(), repositoryRevision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    workingTreeDirty: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()),
    modelSha256: createHash('sha256').update(readFileSync(new URL('../src/geometricWalks/lqc-model.mjs', import.meta.url))).digest('hex') } };
const output = new URL('../public/research/isotropic-lqc-validation-v1.json', import.meta.url);
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
for (const row of refinement) console.log(`${row.population} walkers: L1 ${row.l1.mean.toFixed(4)} ± ${row.l1.ci95.toFixed(4)} (95% CI, eight seeds)`);
console.log(`Saved ${fileURLToPath(output)}`);
