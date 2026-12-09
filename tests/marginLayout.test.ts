import { describe, expect, it } from 'vitest';
import { symbolOf } from '../src/core/grid';
import { MARGIN_VIEW, marginLayout } from '../src/ui/marginLayout';

// The line uses red (0) circle and star, blue (3) circle and the yellow (2) cross.
const used = new Set([symbolOf(0, 0), symbolOf(0, 4), symbolOf(3, 0), symbolOf(2, 5)]);

const inside = (x: { x: number; y: number; size: number }) =>
  x.x >= 0 && x.y >= 0 && x.x + x.size <= MARGIN_VIEW && x.y + x.size <= MARGIN_VIEW;

describe('margin layout', () => {
  it('with nothing picked keeps the 6x6 grid, a row per colour and a column per shape', () => {
    const { mode, slots } = marginLayout(used, -1, -1);
    expect(mode).toBe('all');
    expect(slots).toHaveLength(36);
    expect(slots.filter((s) => s.used).map((s) => s.symbol).sort((a, b) => a - b)).toEqual([...used].sort((a, b) => a - b));
    const blueCircle = slots.find((s) => s.symbol === symbolOf(3, 0))!;
    expect(blueCircle).toMatchObject({ x: 0, y: 300, size: 100 });
  });

  it('with a colour picked draws its six shapes in fixed slots, twice as big', () => {
    const { mode, slots } = marginLayout(used, 0, -1);
    expect(mode).toBe('colour');
    expect(slots.map((s) => s.symbol)).toEqual([0, 1, 2, 3, 4, 5].map((k) => symbolOf(0, k)));
    expect(slots.map((s) => s.used)).toEqual([true, false, false, false, true, false]);
    for (const s of slots) {
      expect(s.size).toBe(200);
      expect(inside(s)).toBe(true);
    }
    // 3 across and 2 down, centred, no two slots overlapping.
    expect(slots.map((s) => [s.x, s.y])).toEqual([[0, 100], [200, 100], [400, 100], [0, 300], [200, 300], [400, 300]]);
  });

  it('keeps each shape in the same slot whatever the line uses', () => {
    const a = marginLayout(used, 0, -1).slots;
    const b = marginLayout(new Set(), 0, -1).slots;
    const c = marginLayout(used, 4, -1).slots;
    for (let k = 0; k < 6; k++) {
      expect([b[k].x, b[k].y]).toEqual([a[k].x, a[k].y]);
      expect([c[k].x, c[k].y]).toEqual([a[k].x, a[k].y]);
    }
  });

  it('with a shape picked draws its six colours the same way', () => {
    const { mode, slots } = marginLayout(used, -1, 0);
    expect(mode).toBe('shape');
    expect(slots.map((s) => s.symbol)).toEqual([0, 1, 2, 3, 4, 5].map((c) => symbolOf(c, 0)));
    expect(slots.map((s) => s.used)).toEqual([true, false, false, true, false, false]);
    expect(slots.every((s) => s.size === 200 && inside(s))).toBe(true);
  });

  it('with a colour and a shape picked draws that one symbol filling the square, or nothing', () => {
    const hit = marginLayout(used, 0, 4);
    expect(hit.mode).toBe('symbol');
    expect(hit.slots).toHaveLength(1);
    expect(hit.slots[0]).toMatchObject({ symbol: symbolOf(0, 4), used: true });
    expect(hit.slots[0].size).toBeGreaterThanOrEqual(0.9 * MARGIN_VIEW);
    expect(inside(hit.slots[0])).toBe(true);

    expect(marginLayout(used, 0, 1)).toEqual({ mode: 'symbol', slots: [] });
  });
});
