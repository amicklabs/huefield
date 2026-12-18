import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { CELLS, boxOf, symbolOf } from '../src/core/grid';
import { range } from '../src/core/rng';
import { Game } from '../src/game/state';
import { cellTap, colourTap, pickerState, type Picks } from '../src/ui/pickerState';

describe('picker state', () => {
  it('outside the box close-up, a colour offers every shape to pick', () => {
    expect(pickerState({ pickColour: -1 })).toMatchObject({ shapesEnabled: false, shapeAction: null });
    expect(pickerState({ pickColour: 3 })).toMatchObject({ hint: 'Pick a shape.', shapesEnabled: true, shapeAction: 'pick' });
  });

  it('shapes only ever pick: nothing in the picker places', () => {
    for (const pickColour of [-1, 0, 3])
      for (const pickSymbol of [-1, symbolOf(3, 2)]) expect([null, 'pick']).toContain(pickerState({ pickColour, pickSymbol }).shapeAction);
  });

  describe('in the box close-up', () => {
    // The box already has colour 2's circle (0) and star (4).
    const inBox = new Set([symbolOf(2, 0), symbolOf(2, 4), symbolOf(5, 1)]);
    const box = (pickColour: number, pickSymbol = -1, shade = false) =>
      pickerState({ pickColour, boxHas: (s) => inBox.has(s), pickSymbol, shade });

    it('a picked colour lights the shapes the box needs and dims the ones it has', () => {
      expect(box(2).shapes).toEqual(['have', 'need', 'need', 'need', 'have', 'need']);
      expect(box(0).shapes).toEqual(new Array(6).fill('need'));
    });

    it('no colour picked: every shape is plain and the hint says how to play', () => {
      const s = box(-1);
      expect(s.shapes).toEqual(new Array(6).fill('plain'));
      expect(s.shapesEnabled).toBe(false);
      expect(s.hint).toMatch(/colour and a shape/);
      expect(s.hint).toMatch(/tap the cell/);
    });

    it('a colour picked: a missing shape picks the symbol', () => {
      const s = box(2);
      expect(s).toMatchObject({ shapesEnabled: true, shapeAction: 'pick' });
      expect(s.hint).toMatch(/missing from this box/);
    });

    it('a symbol picked: the hint says to tap where it goes, and greyed cells only with shading', () => {
      expect(box(2, symbolOf(2, 1)).hint).toBe('Tap the cell where it goes.');
      expect(box(2, symbolOf(2, 1), true).hint).toMatch(/^Greyed/);
      expect(box(2, symbolOf(2, 1))).toMatchObject({ shapesEnabled: true, shapeAction: 'pick' });
    });

    it('a carried symbol already in the box acts like a colour alone', () => {
      expect(box(2, symbolOf(2, 0))).toEqual(box(2));
      expect(box(2, symbolOf(2, 4), true)).toEqual(box(2));
    });

    it('a colour the box already has all of says so and offers no shapes', () => {
      const full = new Set(Array.from({ length: 6 }, (_, k) => symbolOf(1, k)));
      const s = pickerState({ pickColour: 1, boxHas: (x) => full.has(x) });
      expect(s).toMatchObject({ shapesEnabled: false, shapeAction: null });
      expect(s.hint).toMatch(/every shape of this colour/);
    });
  });
});

describe('colour taps', () => {
  const none: Picks = { colour: -1, shape: -1, symbol: -1 };

  it('with a shape picked, a colour makes that symbol and another colour keeps the shape', () => {
    let p: Picks = { ...none, shape: 4 };
    p = colourTap(p, 2);
    expect(p).toEqual({ colour: 2, shape: -1, symbol: symbolOf(2, 4) });
    p = colourTap(p, 5);
    expect(p).toEqual({ colour: 5, shape: -1, symbol: symbolOf(5, 4) });
  });

  it('tapping the picked colour again drops the colour and leaves the shape', () => {
    expect(colourTap({ colour: 3, shape: -1, symbol: symbolOf(3, 1) }, 3)).toEqual({ ...none, shape: 1 });
    expect(colourTap({ ...none, colour: 3 }, 3)).toEqual(none);
  });

  it('a colour with no shape picked picks just the colour', () => {
    expect(colourTap(none, 0)).toEqual({ ...none, colour: 0 });
    expect(colourTap({ ...none, colour: 1 }, 0)).toEqual({ ...none, colour: 0 });
  });

  it('switching from red to orange drops the star only if this box already has an orange star', () => {
    const redStar = { colour: 0, shape: -1, symbol: symbolOf(0, 4) };
    const hasOrangeStar = (s: number) => s === symbolOf(1, 4);
    expect(colourTap(redStar, 1, hasOrangeStar)).toEqual({ ...none, colour: 1 });
    expect(colourTap({ ...none, shape: 4 }, 1, hasOrangeStar)).toEqual({ ...none, colour: 1 });
    expect(colourTap(redStar, 1, () => false).symbol).toBe(symbolOf(1, 4));
    expect(colourTap(redStar, 1).symbol).toBe(symbolOf(1, 4));
  });
});

describe('cell taps', () => {
  it('an empty cell takes the picked symbol', () => {
    expect(cellTap(-1, symbolOf(2, 3))).toBe(symbolOf(2, 3));
    expect(cellTap(-1, 0)).toBe(0);
  });

  it('with no whole symbol picked, a tap does nothing', () => {
    expect(cellTap(-1, -1)).toBe(-1);
  });

  it('a filled cell never takes anything', () => {
    expect(cellTap(7, symbolOf(2, 3))).toBe(-1);
    expect(cellTap(0, -1)).toBe(-1);
    expect(cellTap(symbolOf(2, 3), symbolOf(2, 3))).toBe(-1);
  });

  describe('played on a real board', () => {
    const puzzle = generate('tap-to-place', { targetGivenShare: 0.6 });
    const tap = (g: Game, cell: number, pick: number) => {
      const s = cellTap(g.board[cell], pick);
      return s < 0 ? null : g.place(cell, s);
    };

    it('the right symbol lands and the same pick can place the next copy', () => {
      const g = Game.fromPuzzle(puzzle, 0.6);
      const first = g.singles()[0];
      const pick = first.symbol;
      expect(tap(g, first.cell, pick)?.ok).toBe(true);
      expect(g.board[first.cell]).toBe(pick);
      // Another empty cell, in another box, whose answer is the same symbol.
      const next = range(CELLS).find((i) => g.board[i] < 0 && g.solution[i] === pick && boxOf(i) !== boxOf(first.cell))!;
      expect(tap(g, next, pick)?.ok).toBe(true);
      expect(g.streak).toBe(2);
    });

    it('a wrong symbol bounces and resets the streak, leaving the cell empty', () => {
      const g = Game.fromPuzzle(puzzle, 0.6);
      const first = g.singles()[0];
      tap(g, first.cell, first.symbol);
      const cell = range(CELLS).find((i) => g.board[i] < 0)!;
      const wrong = (g.solution[cell] + 1) % 36;
      expect(tap(g, cell, wrong)).toEqual({ ok: false, reason: 'wrong' });
      expect(g.board[cell]).toBe(-1);
      expect(g.streak).toBe(0);
      expect(g.mistakes).toBe(1);
    });

    it('tapping a filled cell or tapping with nothing picked changes nothing', () => {
      const g = Game.fromPuzzle(puzzle, 0.6);
      const before = JSON.stringify(g.toSave());
      const given = range(CELLS).find((i) => g.isGiven[i])!;
      expect(tap(g, given, g.solution[given])).toBeNull();
      expect(tap(g, range(CELLS).find((i) => g.board[i] < 0)!, -1)).toBeNull();
      expect(JSON.stringify(g.toSave())).toBe(before);
    });
  });
});
