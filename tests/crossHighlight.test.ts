import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { BOX, CELLS, N, boxOf, cellAt, colOf, rowOf } from '../src/core/grid';
import { Game } from '../src/game/state';
import { crossHighlight, inCross } from '../src/ui/crossHighlight';

const puzzle = generate('cross-highlight-tests', { targetGivenShare: 0.55 });
const fresh = () => Game.fromPuzzle(puzzle, 0.55);
const range = (n: number) => Array.from({ length: n }, (_, k) => k);

describe('cross view highlight', () => {
  it('marks every copy in the band and stack, and nothing outside them', () => {
    const g = fresh();
    for (const b of [0, 14, 35]) {
      for (const s of g.boxMissing(b)) {
        const hl = crossHighlight(g.board, b, s);
        const expected = range(CELLS).filter((i) => g.board[i] === s && inCross(i, b));
        expect(hl.copies).toEqual(expected);
        for (const i of hl.copies) expect(boxOf(i)).not.toBe(b);
      }
    }
  });

  it('a copy in the band rules out its row, a copy in the stack its column', () => {
    const g = fresh();
    const b = 21;
    const r0 = ((b / BOX) | 0) * BOX;
    const c0 = (b % BOX) * BOX;
    for (const s of g.boxMissing(b)) {
      const hl = crossHighlight(g.board, b, s);
      const rows = range(BOX).map((k) => r0 + k).filter((r) => range(N).some((c) => g.board[cellAt(r, c)] === s));
      const cols = range(BOX).map((k) => c0 + k).filter((c) => range(N).some((r) => g.board[cellAt(r, c)] === s));
      expect(hl.rows).toEqual(rows);
      expect(hl.cols).toEqual(cols);
      expect(hl.rows.length).toBe(hl.copies.filter((i) => rowOf(i) >= r0 && rowOf(i) < r0 + BOX).length);
      expect(hl.cols.length).toBe(hl.copies.filter((i) => colOf(i) >= c0 && colOf(i) < c0 + BOX).length);
    }
  });

  it('rules out the same cells the box check greys', () => {
    const g = fresh();
    for (let b = 0; b < N; b++) {
      for (const s of g.boxMissing(b)) {
        const hl = crossHighlight(g.board, b, s);
        expect([...hl.ruledOut].sort((x, y) => x - y)).toEqual([...g.boxCheck(b, s).crossed].sort((x, y) => x - y));
      }
    }
  });

  it('a small hand-built board: two copies in the band, one in the stack', () => {
    const board = new Int8Array(CELLS).fill(-1);
    const b = 7; // band 1 (rows 6..11), stack 1 (cols 6..11)
    const s = 4;
    board[cellAt(6, 0)] = s; // band, box 6
    board[cellAt(9, 30)] = s; // band, box 11
    board[cellAt(20, 8)] = s; // stack, box 19
    board[cellAt(30, 30)] = s; // neither: box 35
    board[cellAt(7, 7)] = 0; // a filled cell in the box is never ruled out
    const hl = crossHighlight(board, b, s);
    expect(hl.copies).toEqual([cellAt(6, 0), cellAt(9, 30), cellAt(20, 8)]);
    expect(hl.rows).toEqual([6, 9]);
    expect(hl.cols).toEqual([8]);
    const ruled = new Set(hl.ruledOut);
    for (let r = 6; r < 12; r++) {
      for (let c = 6; c < 12; c++) {
        const i = cellAt(r, c);
        const want = board[i] < 0 && (r === 6 || r === 9 || c === 8);
        expect(ruled.has(i)).toBe(want);
      }
    }
    // Rows 6 and 9 give 12 cells; column 8 adds the 4 on the other rows.
    expect(hl.ruledOut.length).toBe(16);
  });

  it('nothing placed means nothing marked', () => {
    const board = new Int8Array(CELLS).fill(-1);
    expect(crossHighlight(board, 0, 0)).toEqual({ symbol: 0, copies: [], rows: [], cols: [], ruledOut: [] });
  });
});
