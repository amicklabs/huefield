import { describe, expect, it } from 'vitest';
import { patternGrid } from '../src/core/generator';
import { CELLS, N, cellAt, missingInUnit } from '../src/core/grid';

const empty = () => new Int8Array(CELLS).fill(-1);

describe('missingInUnit', () => {
  it('lists every symbol for an empty line', () => {
    const all = Array.from({ length: N }, (_, s) => s);
    expect(missingInUnit(empty(), 0)).toEqual(all);
    expect(missingInUnit(empty(), N + 35)).toEqual(all);
    expect(missingInUnit(empty(), 2 * N + 7)).toEqual(all);
  });

  it('lists nothing for a full line', () => {
    const full = patternGrid();
    for (const u of [0, 17, N, N + 20, 2 * N, 2 * N + 35]) expect(missingInUnit(full, u)).toEqual([]);
  });

  it('drops the symbols placed in the row, and only those', () => {
    const b = empty();
    b[cellAt(4, 0)] = 7;
    b[cellAt(4, 35)] = 30;
    b[cellAt(5, 1)] = 3; // another row: ignored
    const missing = missingInUnit(b, 4);
    expect(missing).toHaveLength(N - 2);
    expect(missing).not.toContain(7);
    expect(missing).not.toContain(30);
    expect(missing).toContain(3);
  });

  it('reads columns down the full height', () => {
    const b = empty();
    b[cellAt(0, 9)] = 0;
    b[cellAt(35, 9)] = 35;
    b[cellAt(12, 10)] = 1; // another column: ignored
    expect(missingInUnit(b, N + 9)).toEqual(Array.from({ length: 34 }, (_, k) => k + 1));
  });

  it('returns symbols in order, so colours stay together', () => {
    const b = patternGrid();
    for (let c = 0; c < N; c += 3) b[cellAt(10, c)] = -1;
    const missing = missingInUnit(b, 10);
    expect(missing).toHaveLength(12);
    expect([...missing].sort((x, y) => x - y)).toEqual(missing);
  });
});
