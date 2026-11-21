import { runLqcQuantum, type QuantumConfig } from './lqc-quantum.mjs';
self.onmessage = (event: MessageEvent<QuantumConfig>) => {
  try {
    const run = runLqcQuantum(event.data, progress => self.postMessage({ type: 'progress', ...progress }));
    self.postMessage({ type: 'complete', run });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'Quantum evolution failed.' });
  }
};
