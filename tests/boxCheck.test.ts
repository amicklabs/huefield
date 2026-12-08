import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { BOX, CELLS, N, boxOf, colOf, rowOf, unitCells } from '../src/core/grid';
import { Game } from '../src/game/state';

const puzzle = generate('box-check-tests', { targetGivenShare: 0.6 });
const fresh = () => Game.fromPuzzle(puzzle, 0.6);
const boxCellsOf = (b: number) => Array.from({ length: N }, (_, k) => unitCells[(2 * N + b) * N + k]);

/** Independent check: does the full row or column of cell i already hold s? */
function lineHas(g: Game, i: number, s: number): boolean {
  for (let k = 0; k < N; k++) {
    if (g.board[rowOf(i) * N + k] === s) return true;
    if (g.board[k * N + colOf(i)] === s) return true;
  }
  return false;
}

describe('what a box is missing', () => {
  it('lists exactly the symbols not placed in the box, in symbol order', () => {
    const g = fresh();
    for (let b = 0; b < N; b++) {
      const present = new Set(boxCellsOf(b).map((i) => g.board[i]).filter((v) => v >= 0));
      const missing = g.boxMissing(b);
      expect(missing).toEqual([...missing].sort((x, y) => x - y));
      expect(missing.length + present.size).toBe(N);
      for (let s = 0; s < N; s++) {
        expect(missing.includes(s)).toBe(!present.has(s));
        expect(g.boxHas(b, s)).toBe(present.has(s));
      }
    }
  });

  it('drops a symbol once it is placed in the box', () => {
    const g = fresh();
    const cell = Array.from({ length: CELLS }, (_, i) => i).find((i) => g.board[i] < 0)!;
    const b = boxOf(cell);
    const s = g.solution[cell];
    expect(g.boxMissing(b)).toContain(s);
    g.place(cell, s);
    expect(g.boxMissing(b)).not.toContain(s);
    expect(g.boxHas(b, s)).toBe(true);
  });
});

describe('box check: crossing off where a symbol cannot go', () => {
  it('splits the empty cells by whether their row or column already has the symbol', () => {
    const g = fresh();
    for (let b = 0; b < N; b += 5) {
      const empties = boxCellsOf(b).filter((i) => g.board[i] < 0);
      for (const s of g.boxMissing(b)) {
        const { open, crossed } = g.boxCheck(b, s);
        expect([...open, ...crossed].sort((x, y) => x - y)).toEqual([...empties].sort((x, y) => x - y));
        for (const i of crossed) expect(lineHas(g, i, s)).toBe(true);
        for (const i of open) expect(lineHas(g, i, s)).toBe(false);
      }
    }
  });

  it('always leaves the right cell open', () => {
    const g = fresh();
    for (let b = 0; b < N; b++) {
      for (const s of g.boxMissing(b)) {
        const answer = boxCellsOf(b).find((i) => g.solution[i] === s)!;
        expect(g.boxCheck(b, s).open).toContain(answer);
      }
    }
  });

  it('finds a box symbol with a single cell left on a fresh puzzle (a hidden single)', () => {
    const g = fresh();
    let found = false;
    for (let b = 0; b < N && !found; b++) for (const s of g.boxMissing(b)) if (g.boxCheck(b, s).open.length === 1) found = true;
    expect(found).toBe(true);
  });

  it('crosses off every empty cell for a symbol the box already has', () => {
    const g = fresh();
    const b = 7;
    const s = boxCellsOf(b).map((i) => g.board[i]).find((v) => v >= 0)!;
    const { open, crossed } = g.boxCheck(b, s);
    expect(open).toEqual([]);
    expect(crossed.length).toBe(boxCellsOf(b).filter((i) => g.board[i] < 0).length);
    expect(crossed.length).toBeLessThan(BOX * BOX);
  });

  it('only reads: it changes neither the board nor the streak', () => {
    const g = fresh();
    const before = { streak: g.streak, mistakes: g.mistakes, board: Array.from(g.board) };
    for (const s of g.boxMissing(3)) g.boxCheck(3, s);
    expect({ streak: g.streak, mistakes: g.mistakes, board: Array.from(g.board) }).toEqual(before);
  });
});
