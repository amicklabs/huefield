// Measures how often a player is rewarded: `npm run rewards [seeds] [share]`.
// Plays each seed to the end with real singles from the game's solver, picked the way a
// person would: stay in one box while it has a move, then go to the nearest box that has one.
// Reports placements until the first reward and the average gap between rewards, counting
// only the big celebrations (box, row, column, collection, solve) as "before" and every
// reward as "after".
import { config } from '../src/config';
import { generate } from '../src/core/generator';
import { boxOf } from '../src/core/grid';
import { Game, type PlaceResult } from '../src/game/state';

const count = Number(process.argv[2] ?? 5);
const share = Number(process.argv[3] ?? config.generator.targetGivenShare);

/** Placement numbers (1-based) at which a reward fired. */
interface Run {
  seed: string;
  placements: number;
  before: number[];
  after: number[];
}

function play(seed: string): Run {
  const g = Game.fromPuzzle(generate(seed, { targetGivenShare: share }), share);
  const run: Run = { seed, placements: 0, before: [], after: [] };
  let box = -1;
  while (!g.solved) {
    const singles = g.singles();
    let move = singles.find((s) => boxOf(s.cell) === box);
    if (!move) {
      box = g.compass(box < 0 ? 0 : box);
      move = singles.find((s) => boxOf(s.cell) === box);
    }
    if (!move) throw new Error(`${seed}: no single to play`);
    const res = g.place(move.cell, move.symbol) as PlaceResult;
    if (!res.ok) throw new Error(`${seed}: solver single was wrong`);
    const n = ++run.placements;
    const big = res.completions.length > 0 || res.collected !== null || res.solved;
    const small = ((res as { rewards?: unknown[] }).rewards ?? []).length > 0;
    if (big) run.before.push(n);
    if (big || small) run.after.push(n);
  }
  return run;
}

/** Gaps between rewards, the first one counted from the start of the game. */
const gaps = (at: number[]) => at.map((n, k) => n - (k ? at[k - 1] : 0));
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f1 = (x: number) => x.toFixed(1);
const EARLY = 100;

function summary(at: number[]) {
  const g = gaps(at);
  return { first: at[0], early: at.filter((n) => n <= EARLY).length, gap: avg(g), maxGap: Math.max(...g), count: at.length };
}
type Summary = ReturnType<typeof summary>;
const cols = (x: Summary) =>
  [String(x.first).padStart(6), String(x.early).padStart(6), f1(x.gap).padStart(8), String(x.maxGap).padStart(8), String(x.count).padStart(6)].join(' ');

const all = { before: [] as Summary[], after: [] as Summary[] };
console.log(`share ${share}, ${count} seeds; policy: stay in a box while it has a single, then go to the nearest ready box`);
console.log(`first = placements until the first reward; early = rewards in the first ${EARLY} placements;`);
console.log('avg gap = placements per reward, counting the wait for the first; max gap = longest wait');
console.log(`${'seed'.padEnd(11)} ${'moves'.padStart(5)} | before: ${' first  early  avg gap  max gap  count'} | after: ${' first  early  avg gap  max gap  count'}`);
for (let k = 0; k < count; k++) {
  const run = play(`rewards-${k}`);
  const b = summary(run.before);
  const a = summary(run.after);
  all.before.push(b);
  all.after.push(a);
  console.log(`${run.seed.padEnd(11)} ${String(run.placements).padStart(5)} |         ${cols(b)} |        ${cols(a)}`);
}
const mean = (xs: Summary[]) => {
  const m = (key: keyof Summary) => f1(avg(xs.map((x) => x[key])));
  return `first ${m('first')}, early ${m('early')}, avg gap ${m('gap')}, max gap ${m('maxGap')}, count ${m('count')}`;
};
console.log(`mean before: ${mean(all.before)}`);
console.log(`mean after:  ${mean(all.after)}`);
