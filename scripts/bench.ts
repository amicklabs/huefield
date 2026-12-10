// Measures generator output and speed in Node: `npm run bench [count] [targetShare] [box]`.
// Pass `box` as the third argument to measure box-only puzzles.
import { generate } from '../src/core/generator';
import { CELLS } from '../src/core/grid';
import { SinglesSolver } from '../src/core/solver';

const count = Number(process.argv[2] ?? 10);
const target = Number(process.argv[3] ?? 0);
const boxOnly = process.argv[4] === 'box';
const solver = new SinglesSolver().setBoxOnly(boxOnly);
const shares: number[] = [];
const times: number[] = [];
for (let k = 0; k < count; k++) {
  const t0 = performance.now();
  const p = generate(`bench-${k}`, { targetGivenShare: target, boxOnly });
  times.push(performance.now() - t0);
  shares.push(p.givenCount / CELLS);
  if (solver.load(p.givens).solve() !== 'solved') throw new Error(`seed bench-${k} not solvable${boxOnly ? ' with box moves' : ''}`);
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (x: number) => (100 * x).toFixed(1) + '%';
console.log(`puzzles: ${count}, target share: ${pct(target)}${boxOnly ? ', box moves only' : ''}`);
console.log(`givens share: mean ${pct(avg(shares))}, min ${pct(Math.min(...shares))}, max ${pct(Math.max(...shares))}`);
console.log(`givens count: mean ${(avg(shares) * CELLS).toFixed(0)}`);
console.log(`time ms: mean ${avg(times).toFixed(0)}, min ${Math.min(...times).toFixed(0)}, max ${Math.max(...times).toFixed(0)}`);
