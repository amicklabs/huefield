import { describe, expect, it } from 'vitest';
import {
  BOX, CELLS, N, UNITS, boxOf, boxOrigin, cellAt, cellUnits, colOf, colourOf, isComplete, isConsistent,
  rowOf, shapeOf, symbolOf, unitCells,
} from '../src/core/grid';
import { patternGrid } from '../src/core/generator';

const empty = () => new Int8Array(CELLS).fill(-1);

describe('grid geometry', () => {
  it('maps cells to rows, columns and boxes', () => {
    expect(cellAt(0, 0)).toBe(0);
    expect(cellAt(35, 35)).toBe(CELLS - 1);
    expect([rowOf(cellAt(7, 13)), colOf(cellAt(7, 13))]).toEqual([7, 13]);
    expect(boxOf(cellAt(0, 0))).toBe(0);
    expect(boxOf(cellAt(5, 6))).toBe(1);
    expect(boxOf(cellAt(6, 5))).toBe(6);
    expect(boxOf(cellAt(35, 35))).toBe(35);
    expect(boxOrigin(7)).toBe(cellAt(6, 6));
  });

  it('every unit holds 36 distinct cells and every cell sits in exactly one row, column and box', () => {
    const seenIn = new Uint8Array(CELLS);
    for (let u = 0; u < UNITS; u++) {
      const cells = new Set<number>();
      for (let k = 0; k < N; k++) cells.add(unitCells[u * N + k]);
      expect(cells.size).toBe(N);
      for (const c of cells) {
        seenIn[c]++;
        expect(Array.from(cellUnits.slice(c * 3, c * 3 + 3))).toContain(u);
      }
    }
    expect(seenIn.every((n) => n === 3)).toBe(true);
  });

  it('splits a symbol into colour and shape and back', () => {
    for (let s = 0; s < N; s++) {
      expect(colourOf(s)).toBeLessThan(BOX);
      expect(shapeOf(s)).toBeLessThan(BOX);
      expect(symbolOf(colourOf(s), shapeOf(s))).toBe(s);
    }
  });
});

describe('validity checker', () => {
  it('accepts an empty board and the pattern grid', () => {
    expect(isConsistent(empty())).toBe(true);
    expect(isComplete(empty())).toBe(false);
    expect(isComplete(patternGrid())).toBe(true);
  });

  it('rejects a duplicate in a row', () => {
    const b = empty();
    b[cellAt(4, 0)] = 9;
    b[cellAt(4, 30)] = 9;
    expect(isConsistent(b)).toBe(false);
  });

  it('rejects a duplicate in a column', () => {
    const b = empty();
    b[cellAt(0, 17)] = 3;
    b[cellAt(29, 17)] = 3;
    expect(isConsistent(b)).toBe(false);
  });

  it('rejects a duplicate in a box that shares no row or column', () => {
    const b = empty();
    b[cellAt(6, 12)] = 20;
    b[cellAt(11, 17)] = 20;
    expect(isConsistent(b)).toBe(false);
  });

  it('accepts the same symbol in different rows, columns and boxes', () => {
    const b = empty();
    b[cellAt(0, 0)] = 5;
    b[cellAt(6, 6)] = 5;
    b[cellAt(35, 13)] = 5;
    expect(isConsistent(b)).toBe(true);
  });

  it('rejects out-of-range symbols', () => {
    const b = empty();
    b[0] = 36;
    expect(isConsistent(b)).toBe(false);
  });

  it('rejects a full grid with two cells swapped', () => {
    const g = patternGrid();
    const t = g[0];
    g[0] = g[1];
    g[1] = t;
    expect(isComplete(g)).toBe(false);
  });
});
