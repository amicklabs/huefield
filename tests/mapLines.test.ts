import { describe, expect, it } from 'vitest';
import { CELLS, cellAt } from '../src/core/grid';
import { mapLines } from '../src/ui/mapLines';

const S = 7; // the symbol under test
const OTHER = 20; // any other symbol, used to fill cells

const empty = () => new Int8Array(CELLS).fill(-1);
const put = (board: Int8Array, cells: [number, number][], v: number) => {
  for (const [r, c] of cells) board[cellAt(r, c)] = v;
  return board;
};

// S in rows 1 to 5 of the top band, each in a different box, so box 0 has only row 0 open.
const rowSetup = () => put(empty(), [[1, 6], [2, 12], [3, 18], [4, 24], [5, 30]], S);
// The same turned on its side: box 0 has only column 0 open.
const colSetup = () => put(empty(), [[6, 1], [12, 2], [18, 3], [24, 4], [30, 5]], S);

describe('mapLines', () => {
  it('reports nothing on an empty board', () => {
    const m = mapLines(empty(), S, -1);
    expect(m.rows.size + m.cols.size + m.boxes.size).toBe(0);
    expect(m.lead).toBe(false);
  });

  it('collects the rows, columns and boxes that hold the symbol, and nothing else', () => {
    const board = put(empty(), [[0, 0], [7, 13]], S);
    put(board, [[35, 35]], OTHER);
    const m = mapLines(board, S, -1);
    expect([...m.rows].sort((a, b) => a - b)).toEqual([0, 7]);
    expect([...m.cols].sort((a, b) => a - b)).toEqual([0, 13]);
    expect([...m.boxes].sort((a, b) => a - b)).toEqual([0, 8]);
  });

  it('finds a row lead when the one open row has one or two empty cells', () => {
    const board = rowSetup();
    expect(mapLines(board, S, -1).lead).toBe(false); // six empty cells
    put(board, [[0, 0], [0, 1], [0, 2]], OTHER);
    expect(mapLines(board, S, -1).lead).toBe(false); // three
    put(board, [[0, 3]], OTHER);
    expect(mapLines(board, S, -1).lead).toBe(true); // two
    put(board, [[0, 4]], OTHER);
    expect(mapLines(board, S, -1).lead).toBe(true); // one
  });

  it('finds a column lead the same way', () => {
    const board = put(colSetup(), [[0, 0], [1, 0], [2, 0]], OTHER);
    expect(mapLines(board, S, -1).lead).toBe(false);
    put(board, [[3, 0]], OTHER);
    expect(mapLines(board, S, -1).lead).toBe(true);
  });

  it('ignores columns when counting the empty cells of the open row', () => {
    // Row 0 of box 0 has empties at columns 3, 4 and 5. S in column 4 elsewhere rules one
    // out, but the count stays at three.
    const board = put(rowSetup(), [[0, 0], [0, 1], [0, 2]], OTHER);
    put(board, [[20, 4]], S);
    expect(mapLines(board, S, -1).lead).toBe(false);
  });

  it('ignores rows when counting the empty cells of the open column', () => {
    const board = put(colSetup(), [[0, 0], [1, 0], [2, 0]], OTHER);
    put(board, [[4, 20]], S);
    expect(mapLines(board, S, -1).lead).toBe(false);
  });

  it('counts an open row with more blanks when the last placement crosses one of them', () => {
    const board = put(rowSetup(), [[0, 0], [0, 1], [0, 2]], OTHER);
    put(board, [[20, 4]], S);
    expect(mapLines(board, S, cellAt(20, 4)).lead).toBe(true);
    // Six blanks also count once crossed.
    const wide = put(rowSetup(), [[20, 4]], S);
    expect(mapLines(wide, S, cellAt(20, 4)).lead).toBe(true);
  });

  it('does not count a last placement whose column misses the blanks', () => {
    const board = put(rowSetup(), [[0, 0], [0, 1], [0, 2]], OTHER);
    put(board, [[20, 1]], S);
    expect(mapLines(board, S, cellAt(20, 1)).lead).toBe(false);
  });

  it('counts an open column with more blanks when the last placement crosses one of them', () => {
    const board = put(colSetup(), [[0, 0], [1, 0], [2, 0]], OTHER);
    put(board, [[4, 20]], S);
    expect(mapLines(board, S, cellAt(4, 20)).lead).toBe(true);
  });

  it('only follows a last placement of the same symbol', () => {
    const board = put(rowSetup(), [[0, 0], [0, 1], [0, 2]], OTHER);
    put(board, [[20, 4]], OTHER);
    expect(mapLines(board, S, cellAt(20, 4)).lead).toBe(false);
    // An empty last cell, as after an undo, doesn't count either.
    expect(mapLines(board, S, cellAt(21, 4)).lead).toBe(false);
  });

  it('gives no lead for a box that already holds the symbol', () => {
    const board = put(rowSetup(), [[0, 0], [0, 1], [0, 2], [0, 3]], OTHER);
    put(board, [[0, 4]], S);
    const m = mapLines(board, S, -1);
    expect(m.boxes.has(0)).toBe(true);
    expect(m.lead).toBe(false);
  });

  it('accepts a plain array board', () => {
    const board = Array.from(put(rowSetup(), [[0, 0], [0, 1], [0, 2], [0, 3]], OTHER));
    expect(mapLines(board, S, -1).lead).toBe(true);
  });
});
