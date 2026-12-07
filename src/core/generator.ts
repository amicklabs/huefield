// Puzzle generator. Builds a full grid from a pattern, shuffles it, then removes
// clues in random order, keeping each removal only if a singles-only solver can
// still finish the puzzle. A puzzle a singles solver can finish has exactly one
// solution, and at every point at least one single is available.

import { BOX, CELLS, N, cellAt } from './grid';
import { hashSeed, mulberry32, range, shuffle, type Rng } from './rng';
import { SinglesSolver } from './solver';

export interface Puzzle {
  seed: string;
  /** Starting board, -1 for empty cells. */
  givens: Int8Array;
  solution: Int8Array;
  givenCount: number;
}

export interface GenerateOptions {
  /** Stop removing clues once givens are at or below this share of the 1,296 cells. */
  targetGivenShare: number;
  onProgress?: (done: number, total: number, givens: number) => void;
}

/** cell(r,c) = (6*(r mod 6) + floor(r/6) + c) mod 36 */
export function patternGrid(): Int8Array {
  const g = new Int8Array(CELLS);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) g[cellAt(r, c)] = (BOX * (r % BOX) + ((r / BOX) | 0) + c) % N;
  return g;
}

/** Order of the 36 lines after permuting lines within each band and permuting the bands. */
function lineOrder(rng: Rng): number[] {
  const bands = shuffle(range(BOX), rng);
  const out: number[] = [];
  for (const b of bands) for (const k of shuffle(range(BOX), rng)) out.push(b * BOX + k);
  return out;
}

export function shuffledSolution(rng: Rng): Int8Array {
  const base = patternGrid();
  const relabel = shuffle(range(N), rng);
  const rows = lineOrder(rng);
  const cols = lineOrder(rng);
  const transpose = rng() < 0.5;
  const g = new Int8Array(CELLS);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const v = relabel[base[cellAt(rows[r], cols[c])]];
      g[transpose ? cellAt(c, r) : cellAt(r, c)] = v;
    }
  return g;
}

export function generate(seed: string, opts: GenerateOptions): Puzzle {
  const rng = mulberry32(hashSeed(seed));
  const solution = shuffledSolution(rng);
  const board = Int8Array.from(solution);
  const order = shuffle(range(CELLS), rng);
  const target = Math.ceil(opts.targetGivenShare * CELLS);
  const solver = new SinglesSolver();
  let givens = CELLS;

  for (let k = 0; k < CELLS && givens > target; k++) {
    const i = order[k];
    const v = board[i];
    board[i] = -1;
    // The board before this removal was solvable, and singles solving only gets
    // easier as cells fill in. So once cell i is deduced again, the rest follows.
    const r = solver.load(board).solve(i);
    if (r === 'reached' || r === 'solved') givens--;
    else board[i] = v;
    if (opts.onProgress && (k & 63) === 63) opts.onProgress(k + 1, CELLS, givens);
  }
  opts.onProgress?.(CELLS, CELLS, givens);
  return { seed, givens: board, solution, givenCount: givens };
}
