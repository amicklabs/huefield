import { describe, expect, it } from 'vitest';
import { patternGrid, shuffledSolution } from '../src/core/generator';
import { CELLS, N, cellAt, isConsistent, rowOf, colOf, boxOf } from '../src/core/grid';
import { mulberry32, range, shuffle } from '../src/core/rng';
import { SinglesSolver, popcount, singlesSolve } from '../src/core/solver';
import { countSolutions } from './helpers/backtrack';
import { playBoxMoves } from './helpers/boxPlay';

const solver = (naked: boolean, hidden: boolean) => Object.assign(new SinglesSolver(), { naked, hidden });

/**
 * Remove clues in random order while the given solver can still finish.
 * With only one technique switched on, this builds puzzles that need that technique.
 */
function minimalFor(sv: SinglesSolver, solution: Int8Array, seed: number): Int8Array {
  const b = Int8Array.from(solution);
  for (const i of shuffle(range(CELLS), mulberry32(seed))) {
    const v = b[i];
    b[i] = -1;
    if (sv.load(b).solve() !== 'solved') b[i] = v;
  }
  return b;
}

describe('popcount', () => {
  it('counts bits', () => {
    expect(popcount(0)).toBe(0);
    expect(popcount(0b1011)).toBe(3);
    expect(popcount((1 << 18) - 1)).toBe(18);
  });
});

describe('candidates', () => {
  it('match a direct scan of row, column and box', () => {
    const g = shuffledSolution(mulberry32(11));
    const b = Int8Array.from(g);
    for (const i of shuffle(range(CELLS), mulberry32(12)).slice(0, 700)) b[i] = -1;
    const sv = new SinglesSolver().load(b);
    for (const i of [0, 37, 500, 777, 1295]) {
      if (b[i] >= 0) continue;
      const used = new Set<number>();
      for (let j = 0; j < CELLS; j++)
        if (b[j] >= 0 && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) used.add(b[j]);
      const expected = range(N).filter((s) => !used.has(s));
      expect(sv.candidates(i)).toEqual(expected);
      expect(sv.candidates(i)).toContain(g[i]);
    }
  });
});

describe('naked singles', () => {
  it('fill a single missing cell', () => {
    const g = patternGrid();
    const b = Int8Array.from(g);
    b[cellAt(10, 20)] = -1;
    const sv = solver(true, false).load(b);
    expect(sv.findSingles()).toEqual([{ cell: cellAt(10, 20), symbol: g[cellAt(10, 20)], kind: 'naked' }]);
    expect(sv.solve()).toBe('solved');
    expect(sv.steps).toBe(1);
    expect(Array.from(sv.board)).toEqual(Array.from(g));
  });

  it('fill a whole empty row, one naked single per cell', () => {
    const g = shuffledSolution(mulberry32(3));
    const b = Int8Array.from(g);
    for (let c = 0; c < N; c++) b[cellAt(17, c)] = -1;
    const sv = solver(true, false).load(b);
    expect(sv.solve()).toBe('solved');
    expect(sv.steps).toBe(N);
    expect(Array.from(sv.board)).toEqual(Array.from(g));
  });

  it('can solve a puzzle built for naked singles that hidden singles alone cannot', () => {
    const g = shuffledSolution(mulberry32(21));
    const p = minimalFor(solver(true, false), g, 22);
    expect(solver(true, false).load(p).solve()).toBe('solved');
    expect(solver(false, true).load(p).solve()).not.toBe('solved');
  });
});

describe('hidden singles', () => {
  it('fill an empty row using only hidden singles', () => {
    const g = patternGrid();
    const b = Int8Array.from(g);
    for (let c = 0; c < N; c++) b[cellAt(0, c)] = -1;
    const sv = solver(false, true).load(b);
    expect(sv.solve()).toBe('solved');
    expect(Array.from(sv.board)).toEqual(Array.from(g));
  });

  it('solve a puzzle built for hidden singles that naked singles alone cannot', () => {
    const g = shuffledSolution(mulberry32(31));
    const p = minimalFor(solver(false, true), g, 32);
    const hiddenOnly = solver(false, true).load(p);
    expect(hiddenOnly.solve()).toBe('solved');
    expect(Array.from(hiddenOnly.board)).toEqual(Array.from(g));
    const nakedOnly = solver(true, false).load(p);
    expect(nakedOnly.solve()).toBe('stuck');
    // At the start, only hidden singles are available.
    const singles = new SinglesSolver().load(p).findSingles();
    expect(singles.length).toBeGreaterThan(0);
    expect(singles.every((s) => s.kind === 'hidden')).toBe(true);
    // And each one it reports is right.
    for (const s of singles) expect(s.symbol).toBe(g[s.cell]);
  });
});

describe('the singles solver does not guess', () => {
  it('makes no move on an empty board', () => {
    const r = singlesSolve(new Int8Array(CELLS).fill(-1));
    expect(r.result).toBe('stuck');
    expect(r.steps).toBe(0);
  });

  it('gets stuck when two rows of a band are empty, a puzzle with two solutions', () => {
    const g = patternGrid();
    const b = Int8Array.from(g);
    for (let c = 0; c < N; c++) {
      b[cellAt(0, c)] = -1;
      b[cellAt(1, c)] = -1;
    }
    // Swapping rows 0 and 1 gives another valid grid, so no sound technique can finish.
    expect(countSolutions(b)).toBe(2);
    const r = singlesSolve(b);
    expect(r.result).toBe('stuck');
    expect(isConsistent(r.board)).toBe(true);
  });

  it('gets stuck, with no wrong moves, when one more given is taken from a singles-minimal puzzle', () => {
    // Such a board needs more than singles (or has several solutions). Either way the
    // solver must stop rather than guess, and whatever it placed must be right.
    const g = shuffledSolution(mulberry32(41));
    const p = minimalFor(new SinglesSolver(), g, 42);
    const givens = range(CELLS).filter((i) => p[i] >= 0);
    for (const i of givens.slice(0, 25)) {
      const b = Int8Array.from(p);
      b[i] = -1;
      const r = singlesSolve(b);
      expect(r.result).toBe('stuck');
      for (let j = 0; j < CELLS; j++) if (r.board[j] >= 0 && r.board[j] !== g[j]) throw new Error(`wrong at ${j}`);
    }
  });

  it('reports a contradiction when a wrong symbol is on the board', () => {
    const g = shuffledSolution(mulberry32(51));
    const b = Int8Array.from(g);
    for (let c = 0; c < N; c++) b[cellAt(5, c)] = -1;
    // Put row 5's first symbol in its second cell: legal locally, wrong globally.
    b[cellAt(5, 1)] = g[cellAt(5, 0)];
    const r = singlesSolve(b).result;
    expect(r).toBe('contradiction');
  });

  it('never places a wrong symbol on random partial boards', () => {
    let placed = 0;
    for (let seed = 0; seed < 40; seed++) {
      const g = shuffledSolution(mulberry32(1000 + seed));
      const b = Int8Array.from(g);
      const removeShare = 0.3 + (seed % 8) * 0.07;
      for (const i of shuffle(range(CELLS), mulberry32(2000 + seed)).slice(0, Math.floor(removeShare * CELLS))) b[i] = -1;
      const r = singlesSolve(b);
      expect(r.result === 'solved' || r.result === 'stuck').toBe(true);
      for (let i = 0; i < CELLS; i++) {
        if (r.board[i] >= 0 && r.board[i] !== g[i]) throw new Error(`seed ${seed}: wrong symbol at ${i}`);
        if (b[i] < 0 && r.board[i] >= 0) placed++;
      }
    }
    expect(placed).toBeGreaterThan(1000);
  });

  it('stops early at the requested cell', () => {
    const g = patternGrid();
    const b = Int8Array.from(g);
    for (let c = 0; c < N; c++) b[cellAt(9, c)] = -1;
    const sv = new SinglesSolver().load(b);
    expect(sv.solve(cellAt(9, 3))).toBe('reached');
    expect(sv.board[cellAt(9, 3)]).toBe(g[cellAt(9, 3)]);
  });
});

describe('box-only mode', () => {
  it('setMoves picks the allowed moves', () => {
    const sv = new SinglesSolver();
    const flags = () => ({ naked: sv.naked, hidden: sv.hidden, boxOnly: sv.boxOnly });
    expect(flags()).toEqual({ naked: true, hidden: true, boxOnly: false });
    expect((sv.setMoves('box'), flags())).toEqual({ naked: false, hidden: true, boxOnly: true });
    expect((sv.setMoves('hidden'), flags())).toEqual({ naked: false, hidden: true, boxOnly: false });
    expect((sv.setMoves('singles'), flags())).toEqual({ naked: true, hidden: true, boxOnly: false });
  });

  it('gets as far as an independent box-moves-only player, on random partial boards', () => {
    const sv = new SinglesSolver().setMoves('box');
    for (let seed = 0; seed < 12; seed++) {
      const sol = shuffledSolution(mulberry32(seed));
      const b = Int8Array.from(sol);
      const rng = mulberry32(seed + 100);
      for (let i = 0; i < CELLS; i++) if (rng() < 0.5) b[i] = -1;
      const r = sv.load(b).solve();
      const played = playBoxMoves(b);
      expect(r === 'solved').toBe(played.left === 0);
      expect(Array.from(sv.board).filter((v) => v < 0).length).toBe(played.left);
      for (let i = 0; i < CELLS; i++) if (sv.board[i] >= 0) expect(sv.board[i]).toBe(sol[i]);
    }
  });
});
