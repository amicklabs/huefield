import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { BOX, CELLS, boxOf, boxOrigin, colourOf, shapeOf, symbolOf } from '../src/core/grid';
import { Game } from '../src/game/state';
import { inCross } from '../src/ui/crossHighlight';
import { pickDim, pickLit, pickMatches, type Pick } from '../src/ui/pickHighlight';
import { boardPickerState } from '../src/ui/pickerState';

const puzzle = generate('pick-highlight-tests', { targetGivenShare: 0.55 });
const fresh = () => Game.fromPuzzle(puzzle, 0.55);
const range = (n: number) => Array.from({ length: n }, (_, k) => k);
const pick = (p: Partial<Pick>): Pick => ({ colour: -1, shape: -1, symbol: -1, ...p });

describe('map and cross pick dimming', () => {
  it('nothing picked dims nothing', () => {
    expect(pickDim(fresh().board, pick({}))).toBeNull();
  });

  it('a colour keeps every placed symbol of that colour bright and dims the rest, empty cells too', () => {
    const g = fresh();
    const dim = new Set(pickDim(g.board, pick({ colour: 3 })));
    for (const i of range(CELLS)) {
      const v = g.board[i];
      expect(dim.has(i)).toBe(!(v >= 0 && colourOf(v) === 3));
    }
  });

  it('a shape on its own keeps that shape bright in every colour', () => {
    const g = fresh();
    const dim = new Set(pickDim(g.board, pick({ shape: 4 })));
    const bright = range(CELLS).filter((i) => !dim.has(i));
    expect(bright.length).toBeGreaterThan(0);
    for (const i of bright) expect(shapeOf(g.board[i])).toBe(4);
    expect(new Set(bright.map((i) => colourOf(g.board[i]))).size).toBe(BOX);
  });

  it('a colour and a shape keep only that symbol bright, the colour alone no longer counts', () => {
    const g = fresh();
    const s = symbolOf(2, 5);
    const dim = new Set(pickDim(g.board, pick({ colour: 2, symbol: s })));
    for (const i of range(CELLS)) expect(dim.has(i)).toBe(g.board[i] !== s);
  });

  it('never marks empty cells as places a symbol could go: every empty cell dims', () => {
    const g = fresh();
    for (const p of [pick({ colour: 0 }), pick({ shape: 1 }), pick({ symbol: 7 })]) {
      const dim = new Set(pickDim(g.board, p));
      for (const i of range(CELLS)) if (g.board[i] < 0) expect(dim.has(i)).toBe(true);
    }
  });

  it('in the Cross view only the shown boxes dim, and kept cells stay bright', () => {
    const g = fresh();
    const b = 14;
    const shown = (x: number) => inCross(boxOrigin(x), b);
    const dim = pickDim(g.board, pick({ symbol: 9 }), shown, (i) => boxOf(i) === b)!;
    for (const i of dim) {
      expect(inCross(i, b)).toBe(true);
      expect(boxOf(i)).not.toBe(b);
      expect(g.board[i]).not.toBe(9);
    }
  });

  it('matches by symbol first, then colour, then shape', () => {
    const s = symbolOf(1, 2);
    expect(pickMatches(pick({ colour: 1, symbol: symbolOf(1, 3) }), s)).toBe(false);
    expect(pickMatches(pick({ colour: 1 }), s)).toBe(true);
    expect(pickMatches(pick({ shape: 2 }), s)).toBe(true);
    expect(pickMatches(pick({ shape: 2 }), -1)).toBe(false);
  });
});

describe('map and cross picker', () => {
  it('offers every shape and never places', () => {
    for (const [c, sh, sym] of [[-1, -1, -1], [2, -1, -1], [-1, 3, -1], [2, -1, symbolOf(2, 3)]]) {
      const ps = boardPickerState(c, sh, sym);
      expect(ps.shapesEnabled).toBe(true);
      expect(ps.shapeAction).not.toBe('place');
      expect(ps.shapes).toEqual(new Array(6).fill('plain'));
      expect(ps.dimColours).toEqual(new Array(6).fill(false));
    }
  });

  it('with a colour picked a shape tap picks that symbol', () => {
    expect(boardPickerState(2, -1, -1).shapeAction).toBe('check');
    expect(boardPickerState(-1, 2, -1).shapeAction).toBeNull();
  });
});


describe('pickLit', () => {
  it('lists exactly the shown, unkept cells that match, and none of them are dimmed', () => {
    const g = fresh();
    const p = pick({ colour: 2 });
    const shown = (b: number) => b % 2 === 0;
    const keep = (i: number) => i % 7 === 0;
    const lit = pickLit(g.board, p, shown, keep);
    const dim = new Set(pickDim(g.board, p, shown, keep));
    for (const i of lit) {
      expect(pickMatches(p, g.board[i])).toBe(true);
      expect(shown(Math.floor(i / 216) * 6 + Math.floor((i % 36) / 6))).toBe(true);
      expect(keep(i)).toBe(false);
      expect(dim.has(i)).toBe(false);
    }
    let expected = 0;
    for (let i = 0; i < 1296; i++) if (shown(Math.floor(i / 216) * 6 + Math.floor((i % 36) / 6)) && !keep(i) && pickMatches(p, g.board[i])) expected++;
    expect(lit.length).toBe(expected);
  });

  it('is empty when nothing is picked', () => {
    expect(pickLit(fresh().board, pick({}))).toEqual([]);
  });
});
