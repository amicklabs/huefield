import { describe, expect, it } from 'vitest';
import { symbolOf } from '../src/core/grid';
import { colourTap, pickerState, type Picks } from '../src/ui/pickerState';

describe('picker state', () => {
  const state = (selected: number, pickColour: number) => pickerState({ selected, pickColour });

  it('outside the box close-up, shapes need a cell and a colour', () => {
    expect(state(-1, 2)).toMatchObject({ hint: 'Tap an empty cell, then pick a shape.', shapesEnabled: false, shapeAction: null });
    expect(state(40, -1)).toMatchObject({ shapesEnabled: false });
    expect(state(40, 3)).toMatchObject({ hint: 'Pick a shape.', shapesEnabled: true, shapeAction: 'place' });
  });

  it('shapes only ever place or check: there is no Spotlight', () => {
    for (const selected of [-1, 40])
      for (const pickColour of [-1, 0, 3]) expect([null, 'place', 'check']).toContain(state(selected, pickColour).shapeAction);
  });

  describe('in the box close-up', () => {
    // The box already has colour 2's circle (0) and star (4).
    const inBox = new Set([symbolOf(2, 0), symbolOf(2, 4), symbolOf(5, 1)]);
    const box = (selected: number, pickColour: number, checkSymbol = -1) =>
      pickerState({ selected, pickColour, boxHas: (s) => inBox.has(s), checkSymbol });

    it('a picked colour lights the shapes the box needs and dims the ones it has', () => {
      expect(box(-1, 2).shapes).toEqual(['have', 'need', 'need', 'need', 'have', 'need']);
      expect(box(40, 2).shapes).toEqual(['have', 'need', 'need', 'need', 'have', 'need']);
      expect(box(-1, 0).shapes).toEqual(new Array(6).fill('need'));
    });

    it('no colour picked: every shape is plain and the hint explains both uses', () => {
      const s = box(-1, -1);
      expect(s.shapes).toEqual(new Array(6).fill('plain'));
      expect(s.shapesEnabled).toBe(false);
      expect(s.hint).toMatch(/place/);
      expect(s.hint).toMatch(/check/);
    });

    it('no cell selected: a shape checks instead of placing', () => {
      const s = box(-1, 2);
      expect(s).toMatchObject({ shapesEnabled: true, shapeAction: 'check' });
      expect(s.hint).toMatch(/missing from this box/);
      expect(s.hint).toMatch(/grey the cells/);
    });

    it('after a check, the hint says how to read it and what to do next', () => {
      const s = box(-1, 2, symbolOf(2, 1));
      expect(s.shapeAction).toBe('check');
      expect(s.hint).toMatch(/Greyed/);
      expect(s.hint).toMatch(/Tap a cell/);
      expect(s.hint).toMatch(/shape again/);
    });

    it('a cell selected: a shape places, even while a check is showing', () => {
      expect(box(40, 2)).toMatchObject({ shapesEnabled: true, shapeAction: 'place' });
      expect(box(40, 2, symbolOf(2, 1)).shapeAction).toBe('place');
      expect(box(40, -1)).toMatchObject({ shapesEnabled: false, shapeAction: null });
    });

    it('a colour the box already has all of says so and offers no shapes', () => {
      const full = new Set(Array.from({ length: 6 }, (_, k) => symbolOf(1, k)));
      for (const selected of [-1, 40]) {
        const s = pickerState({ selected, pickColour: 1, boxHas: (x) => full.has(x) });
        expect(s).toMatchObject({ shapesEnabled: false, shapeAction: null });
        expect(s.hint).toMatch(/every shape of this colour/);
      }
    });

    describe('with a cell selected', () => {
      // The cell could be colour 2's square (1) or colour 4's cross (5). Colour 2's triangle
      // and diamond are missing from the box but its board row or column already has them.
      const could = new Set([symbolOf(2, 1), symbolOf(4, 5)]);
      const cell = (pickColour: number) =>
        pickerState({ selected: 40, pickColour, boxHas: (s) => inBox.has(s), cellCould: (s) => could.has(s) });

      it('lights only the shapes the cell could be, matching the Could be list', () => {
        expect(cell(2).shapes).toEqual(['have', 'need', 'out', 'out', 'have', 'out']);
        expect(cell(2)).toMatchObject({ shapesEnabled: true, shapeAction: 'place', hint: 'Pick a lit shape to place it.' });
        for (let c = 0; c < 6; c++)
          for (let k = 0; k < 6; k++) expect(cell(c).shapes[k] === 'need').toBe(could.has(symbolOf(c, k)));
      });

      it('dims the colours with nothing that fits the cell', () => {
        expect(cell(-1).dimColours).toEqual([true, true, false, true, false, true]);
        expect(cell(-1)).toMatchObject({ hint: 'Pick a colour.', shapesEnabled: false });
      });

      it('a colour with nothing that fits says so', () => {
        expect(cell(0)).toMatchObject({ shapesEnabled: false, shapeAction: null });
        expect(cell(0).hint).toMatch(/None of this colour fits this cell/);
      });

      it('dims no colours without a cell', () => {
        expect(box(-1, 2).dimColours).toEqual(new Array(6).fill(false));
      });
    });
  });
});

describe('colour taps', () => {
  const none: Picks = { colour: -1, shape: -1, symbol: -1 };

  it('with a shape picked, a colour makes that symbol and another colour keeps the shape', () => {
    let p: Picks = { ...none, shape: 4 };
    p = colourTap(p, 2, false);
    expect(p).toEqual({ colour: 2, shape: -1, symbol: symbolOf(2, 4) });
    p = colourTap(p, 5, false);
    expect(p).toEqual({ colour: 5, shape: -1, symbol: symbolOf(5, 4) });
  });

  it('tapping the picked colour again drops the colour and leaves the shape', () => {
    expect(colourTap({ colour: 3, shape: -1, symbol: symbolOf(3, 1) }, 3, false)).toEqual({ ...none, shape: 1 });
    expect(colourTap({ ...none, colour: 3 }, 3, false)).toEqual(none);
  });

  it('a colour with no shape picked picks just the colour', () => {
    expect(colourTap(none, 0, false)).toEqual({ ...none, colour: 0 });
    expect(colourTap({ ...none, colour: 1 }, 0, false)).toEqual({ ...none, colour: 0 });
  });

  it('with a cell selected a colour only toggles, so a shape tap still places', () => {
    expect(colourTap({ ...none, shape: 4 }, 2, true)).toEqual({ ...none, colour: 2 });
    expect(colourTap({ ...none, colour: 2 }, 2, true)).toEqual(none);
    expect(colourTap({ colour: 2, shape: -1, symbol: symbolOf(2, 4) }, 1, true)).toEqual({ ...none, colour: 1 });
  });
});
