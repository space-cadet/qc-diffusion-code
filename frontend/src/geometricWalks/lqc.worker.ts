import { runLqcWalk, type LqcConfig } from './lqc-model.mjs';

self.onmessage = (event: MessageEvent<LqcConfig>) => {
  try {
    const run = runLqcWalk(event.data, progress => self.postMessage({ type: 'progress', ...progress }));
    self.postMessage({ type: 'complete', run });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'The LQC run failed.' });
  }
};
