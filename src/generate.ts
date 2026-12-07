// Main-thread client for the generator worker.
import type { Puzzle } from './core/generator';
import type { GenMessage, GenRequest } from './gen.worker';

export function generateInWorker(
  req: GenRequest,
  onProgress?: (done: number, total: number) => void,
): Promise<{ puzzle: Puzzle; ms: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<GenMessage>) => {
      const m = e.data;
      if (m.type === 'progress') onProgress?.(m.done, m.total);
      else {
        worker.terminate();
        resolve({ puzzle: { seed: m.seed, givens: m.givens, solution: m.solution, givenCount: m.givenCount }, ms: m.ms });
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(e);
    };
    worker.postMessage(req);
  });
}

export const randomSeed = () => Math.random().toString(36).slice(2, 8);
