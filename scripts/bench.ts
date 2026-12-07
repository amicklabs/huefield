// Measures generator output and speed in Node: `npm run bench [count] [targetShare]`.
import { generate } from '../src/core/generator';
import { CELLS } from '../src/core/grid';
import { singlesSolve } from '../src/core/solver';

const count = Number(process.argv[2] ?? 10);
const target = Number(process.argv[3] ?? 0);
const shares: number[] = [];
const times: number[] = [];
for (let k = 0; k < count; k++) {
  const t0 = performance.now();
  const p = generate(`bench-${k}`, { targetGivenShare: target });
  times.push(performance.now() - t0);
  shares.push(p.givenCount / CELLS);
  const s = singlesSolve(p.givens);
  if (s.result !== 'solved') throw new Error(`seed bench-${k} not singles-solvable`);
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (x: number) => (100 * x).toFixed(1) + '%';
console.log(`puzzles: ${count}, target share: ${pct(target)}`);
console.log(`givens share: mean ${pct(avg(shares))}, min ${pct(Math.min(...shares))}, max ${pct(Math.max(...shares))}`);
console.log(`givens count: mean ${(avg(shares) * CELLS).toFixed(0)}`);
console.log(`time ms: mean ${avg(times).toFixed(0)}, min ${Math.min(...times).toFixed(0)}, max ${Math.max(...times).toFixed(0)}`);
