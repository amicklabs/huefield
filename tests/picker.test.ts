import { describe, expect, it } from 'vitest';
import { symbolOf } from '../src/core/grid';
import { pickerState, type Mode } from '../src/ui/pickerState';

describe('picker state', () => {
  const state = (mode: Mode, selected: number, pickColour: number) => pickerState({ mode, selected, pickColour });

  it('outside the box close-up, shapes need a cell and a colour', () => {
    expect(state('place', -1, 2)).toMatchObject({ hint: 'Tap an empty cell, then pick a shape.', shapesEnabled: false, shapeAction: null });
    expect(state('place', 40, -1)).toMatchObject({ shapesEnabled: false });
    expect(state('place', 40, 3)).toMatchObject({ hint: 'Pick a shape.', shapesEnabled: true, shapeAction: 'place' });
  });

  it('spotlight needs no cell, filter never shows shapes', () => {
    expect(state('spotlight', -1, -1).shapesEnabled).toBe(false);
    expect(state('spotlight', -1, 1)).toMatchObject({ hint: 'Spotlight: pick a shape.', shapesEnabled: true, shapeAction: 'spotlight' });
    expect(state('filter', 40, 1)).toMatchObject({ hint: 'Filter: pick a colour.', shapesEnabled: false, shapeAction: null });
  });

  describe('in the box close-up', () => {
    // The box already has colour 2's circle (0) and star (4).
    const inBox = new Set([symbolOf(2, 0), symbolOf(2, 4), symbolOf(5, 1)]);
    const box = (selected: number, pickColour: number, checkSymbol = -1, mode: Mode = 'place') =>
      pickerState({ mode, selected, pickColour, boxHas: (s) => inBox.has(s), checkSymbol });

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
      expect(s.hint).toMatch(/cross off/);
    });

    it('after a check, the hint says how to read it and what to do next', () => {
      const s = box(-1, 2, symbolOf(2, 1));
      expect(s.shapeAction).toBe('check');
      expect(s.hint).toMatch(/Crossed off/);
      expect(s.hint).toMatch(/Tap a cell/);
    });

    it('a cell selected: a shape places, even while a check is showing', () => {
      expect(box(40, 2)).toMatchObject({ shapesEnabled: true, shapeAction: 'place' });
      expect(box(40, 2, symbolOf(2, 1)).shapeAction).toBe('place');
      expect(box(40, -1)).toMatchObject({ shapesEnabled: false, shapeAction: null });
    });

    it('a colour the box already has all of says so and offers no shapes', () => {
      const full = new Set(Array.from({ length: 6 }, (_, k) => symbolOf(1, k)));
      for (const selected of [-1, 40]) {
        const s = pickerState({ mode: 'place', selected, pickColour: 1, boxHas: (x) => full.has(x) });
        expect(s).toMatchObject({ shapesEnabled: false, shapeAction: null });
        expect(s.hint).toMatch(/every shape of this colour/);
      }
    });

    it('spotlight is board-wide, so it does not dim shapes the box has', () => {
      expect(box(-1, 2, -1, 'spotlight').shapes).toEqual(new Array(6).fill('plain'));
    });
  });
});
