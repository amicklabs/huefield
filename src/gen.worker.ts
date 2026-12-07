// Runs the generator off the main thread.
import { generate } from './core/generator';

export interface GenRequest {
  seed: string;
  share: number;
}

export type GenMessage =
  | { type: 'progress'; done: number; total: number; givens: number }
  | { type: 'done'; seed: string; givens: Int8Array; solution: Int8Array; givenCount: number; ms: number };

self.onmessage = (e: MessageEvent<GenRequest>) => {
  const { seed, share } = e.data;
  const t0 = performance.now();
  const p = generate(seed, {
    targetGivenShare: share,
    onProgress: (done, total, givens) => postMessage({ type: 'progress', done, total, givens } satisfies GenMessage),
  });
  const msg: GenMessage = { type: 'done', ...p, ms: performance.now() - t0 };
  postMessage(msg, { transfer: [p.givens.buffer, p.solution.buffer] });
};
