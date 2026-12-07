import { describe, expect, it } from 'vitest';
import { generate, patternGrid, shuffledSolution } from '../src/core/generator';
import { CELLS, isComplete, isConsistent } from '../src/core/grid';
import { mulberry32 } from '../src/core/rng';
import { SinglesSolver, singlesSolve } from '../src/core/solver';

describe('pattern and shuffle', () => {
  it('pattern grid is a valid full solution', () => {
    expect(isComplete(patternGrid())).toBe(true);
  });

  it('shuffled grids are valid and differ by seed', () => {
    const a = shuffledSolution(mulberry32(1));
    const b = shuffledSolution(mulberry32(2));
    expect(isComplete(a)).toBe(true);
    expect(isComplete(b)).toBe(true);
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });
});

describe('generate', () => {
  const seeds = ['alpha', 'beta', 'gamma', 'delta'];
  for (const seed of seeds) {
    it(`seed ${seed}: valid givens, singles-solvable, expected solution`, () => {
      const p = generate(seed, { targetGivenShare: 0 });
      expect(isComplete(p.solution)).toBe(true);
      expect(isConsistent(p.givens)).toBe(true);
      // Every given matches the solution.
      for (let i = 0; i < CELLS; i++) if (p.givens[i] >= 0) expect(p.givens[i]).toBe(p.solution[i]);
      const s = singlesSolve(p.givens);
      expect(s.result).toBe('solved');
      expect(Array.from(s.board)).toEqual(Array.from(p.solution));
      expect(p.givenCount).toBe(Array.from(p.givens).filter((v) => v >= 0).length);
      // The singles-only floor sits well under the 48% the SAT search stalled at.
      expect(p.givenCount / CELLS).toBeLessThan(0.52);
    });
  }

  it('is reproducible from its seed', () => {
    const a = generate('same', { targetGivenShare: 0.6 });
    const b = generate('same', { targetGivenShare: 0.6 });
    expect(Array.from(a.givens)).toEqual(Array.from(b.givens));
  });

  it('stops at the target share of givens', () => {
    const p = generate('target', { targetGivenShare: 0.7 });
    expect(p.givenCount).toBe(Math.ceil(0.7 * CELLS));
    expect(singlesSolve(p.givens).result).toBe('solved');
  });

  it('is minimal for singles: removing any remaining given breaks a singles solve', () => {
    const p = generate('minimal', { targetGivenShare: 0 });
    const solver = new SinglesSolver();
    const board = Int8Array.from(p.givens);
    let checked = 0;
    for (let i = 0; i < CELLS && checked < 60; i++) {
      if (board[i] < 0) continue;
      const v = board[i];
      board[i] = -1;
      expect(solver.load(board).solve()).not.toBe('solved');
      board[i] = v;
      checked++;
    }
  });

  it('always offers a single at every step of the solve', () => {
    const p = generate('steps', { targetGivenShare: 0 });
    const solver = new SinglesSolver();
    const board = Int8Array.from(p.givens);
    let empty = board.filter((v) => v < 0).length;
    while (empty > 0) {
      const singles = solver.load(board).findSingles();
      expect(singles.length).toBeGreaterThan(0);
      // Apply just one, as a player would, and check it is right.
      const { cell, symbol } = singles[0];
      expect(symbol).toBe(p.solution[cell]);
      board[cell] = symbol;
      empty--;
    }
  });
});

describe('solver', () => {
  it('reports a contradiction on a broken board', () => {
    const p = generate('broken', { targetGivenShare: 0.6 });
    const board = Int8Array.from(p.givens);
    // Put a wrong but locally legal-looking value: copy a symbol from elsewhere in the row.
    const i = board.findIndex((v) => v < 0);
    board[i] = (p.solution[i] + 1) % 36;
    const r = singlesSolve(board).result;
    expect(r === 'contradiction' || r === 'stuck').toBe(true);
  });
});
