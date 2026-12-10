// Puzzle generator. Builds a full grid from a pattern, shuffles it, then removes
// clues in random order, keeping each removal only if a singles solver can still
// finish the puzzle. A puzzle a singles solver can finish has exactly one solution,
// and at every point at least one move of the allowed kind is available.
// By default the solver uses hidden singles only, never "only one symbol fits this
// cell". With moves: 'box' it uses only box moves (a symbol with one possible cell in
// its box). Fewer kinds of move can need more givens; when the target share is out of
// reach, the generator stops at the lowest share it can get.

import { BOX, CELLS, N, cellAt } from './grid';
import { hashSeed, mulberry32, range, shuffle, type Rng } from './rng';
import { SinglesSolver, type Moves } from './solver';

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
  /**
   * Which moves the puzzle may need: 'hidden' (the default) for hidden singles in rows,
   * columns and boxes, 'box' for box moves alone, 'singles' to allow naked singles too
   * (the generator before issue #50, kept for measuring).
   */
  moves?: Moves;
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
export function lineOrder(rng: Rng): number[] {
  const bands = shuffle(range(BOX), rng);
  const out: number[] = [];
  for (const b of bands) for (const k of shuffle(range(BOX), rng)) out.push(b * BOX + k);
  return out;
}

// Each shuffle operation maps one valid grid to another valid grid.

/** Rename symbols: new value = perm[old value]. */
export function relabel(g: Int8Array, perm: number[]): Int8Array {
  return g.map((v) => (v < 0 ? v : perm[v]));
}

/** Row r of the result is row order[r] of g. order must keep rows inside bands as whole bands. */
export function permuteRows(g: Int8Array, order: number[]): Int8Array {
  const out = new Int8Array(CELLS);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out[cellAt(r, c)] = g[cellAt(order[r], c)];
  return out;
}

export function permuteCols(g: Int8Array, order: number[]): Int8Array {
  const out = new Int8Array(CELLS);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out[cellAt(r, c)] = g[cellAt(r, order[c])];
  return out;
}

export function transpose(g: Int8Array): Int8Array {
  const out = new Int8Array(CELLS);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out[cellAt(c, r)] = g[cellAt(r, c)];
  return out;
}

export function shuffledSolution(rng: Rng): Int8Array {
  let g = relabel(patternGrid(), shuffle(range(N), rng));
  g = permuteRows(g, lineOrder(rng));
  g = permuteCols(g, lineOrder(rng));
  return rng() < 0.5 ? transpose(g) : g;
}

export function generate(seed: string, opts: GenerateOptions): Puzzle {
  const rng = mulberry32(hashSeed(seed));
  const solution = shuffledSolution(rng);
  const board = Int8Array.from(solution);
  const order = shuffle(range(CELLS), rng);
  const target = Math.ceil(opts.targetGivenShare * CELLS);
  const solver = new SinglesSolver();
  solver.setMoves(opts.moves ?? 'hidden');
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
