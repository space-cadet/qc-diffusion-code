import type { LqcConfig, LqcSite } from './lqc-model.mjs';
export interface QuantumConfig extends LqcConfig { phiDuration: number; phaseK: number; phaseMode: 'none' | 'log' | 'linear' | 'chirped'; phaseCurvature: number }
export interface QuantumFrame { phi: number; probability: number[]; real: number[]; imaginary: number[]; mass: number; mean: number; standardDeviation: number; momentumMean: number; edgeProbability: number }
export interface QuantumRun {
  schema: string; config: QuantumConfig; convention: string; upperBoundary: string;
  lattice: LqcSite[]; frames: QuantumFrame[]; frequencies: number[];
  initialProbability: number[]; initialReal: number[]; initialImaginary: number[];
  momentumMean: number; momentumStandardDeviation: number; maxNormError: number;
  maxMomentumError: number; maxEdgeProbability: number; elapsedMs: number;
}
export function diagonalizeTridiagonal(diagonal: number[], offDiagonal: number[], onProgress?: (fraction: number) => void): { values: Float64Array; vectors: Float64Array[] };
export function runLqcQuantum(input: Partial<QuantumConfig>, onProgress?: (progress: {phase: string; fraction: number}) => void): QuantumRun;
