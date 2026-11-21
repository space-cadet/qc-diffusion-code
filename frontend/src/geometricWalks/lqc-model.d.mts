export interface LqcConfig {
  seed: number; population: number; sites: number; initialIndex: number;
  profile: 'point' | 'gaussian' | 'log-gaussian' | 'uniform' | 'two-gaussian' | 'exponential' | 'custom'; width: number; finalTime: number; intervals: number;
  secondIndex: number; secondWidth: number; mixtureWeight: number; rangeStart: number; rangeEnd: number; customState: string;
}
export interface LqcSite { v: number; up: number; down: number; weight: number }
export interface LqcPoint { time: number; v: number }
export interface LqcFrame {
  time: number; probability: number[]; reference: number[]; mass: number; mean: number;
  standardDeviation: number; referenceMean: number; referenceStandardDeviation: number;
  referenceMass: number; l1: number; l2: number; expectedL2: number;
  upperHitFraction: number; referenceUpperMass: number;
}
export interface LqcRun {
  schema: string; config: LqcConfig; units: { volume: string; time: string }; source: string;
  sector: string; upperBoundary: string; lattice: LqcSite[]; frames: LqcFrame[];
  paths: LqcPoint[][]; firstPathEvents: LqcPoint[]; totalJumps: number;
  referenceTailBound: number; referenceMassError: number; elapsedMs: number;
}
export interface LqcProgress { phase: 'reference' | 'walkers'; fraction: number; events?: number }
export const LQC_SCHEMA: string;
export const DEFAULT_LQC_CONFIG: Readonly<LqcConfig>;
export function validateConfig(input?: Partial<LqcConfig>): LqcConfig;
export function volumeAt(index: number): number;
export function apsRates(v: number): { up: number; down: number; weight: number };
export function makeLattice(sites: number): LqcSite[];
export function initialProbabilities(config: Partial<LqcConfig>): number[];
export function forwardGenerator(probabilities: number[], lattice: LqcSite[]): Float64Array;
export function propagateReference(initial: number[], lattice: LqcSite[], duration: number, maxPoissonMean?: number): { probabilities: number[]; tailBound: number };
export function probabilitySummary(probability: number[], lattice: LqcSite[]): { mass: number; mean: number; standardDeviation: number };
export function runLqcWalk(input?: Partial<LqcConfig>, onProgress?: (progress: LqcProgress) => void): LqcRun;

export function initialPhases(config: Partial<LqcConfig>): number[];
