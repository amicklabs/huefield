import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { BOX, CELLS, colourOf, shapeOf, symbolOf } from '../src/core/grid';
import { Game } from '../src/game/state';
import { pickDim, pickMatches, type Pick } from '../src/ui/pickHighlight';
import { boardPickerState } from '../src/ui/pickerState';

const puzzle = generate('pick-highlight-tests', { targetGivenShare: 0.55 });
const fresh = () => Game.fromPuzzle(puzzle, 0.55);
const range = (n: number) => Array.from({ length: n }, (_, k) => k);
const pick = (p: Partial<Pick>): Pick => ({ colour: -1, shape: -1, symbol: -1, ...p });

describe('map pick dimming', () => {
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

  it('matches by symbol first, then colour, then shape', () => {
    const s = symbolOf(1, 2);
    expect(pickMatches(pick({ colour: 1, symbol: symbolOf(1, 3) }), s)).toBe(false);
    expect(pickMatches(pick({ colour: 1 }), s)).toBe(true);
    expect(pickMatches(pick({ shape: 2 }), s)).toBe(true);
    expect(pickMatches(pick({ shape: 2 }), -1)).toBe(false);
  });
});

describe('map picker', () => {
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

