import { describe, expect, it } from 'vitest';
import { pickerState, type Mode } from '../src/ui/pickerState';

describe('picker state', () => {
  const state = (mode: Mode, selected: number, pickColour: number) => pickerState({ mode, selected, pickColour });

  it('after a placement clears the pick, the hint asks for a cell and shapes are off', () => {
    const s = state('place', -1, -1);
    expect(s.hint).toBe('Tap an empty cell, then pick a colour and a shape.');
    expect(s.shapesEnabled).toBe(false);
  });

  it('a colour picked with no cell selected keeps shapes off and says why', () => {
    const s = state('place', -1, 2);
    expect(s.hint).toBe('Tap an empty cell, then pick a shape.');
    expect(s.shapesEnabled).toBe(false);
  });

  it('shapes turn on only once both a cell and a colour are chosen', () => {
    expect(state('place', 40, -1)).toEqual({ hint: 'Pick a colour.', shapesEnabled: false });
    expect(state('place', 40, 3)).toEqual({ hint: 'Pick a shape.', shapesEnabled: true });
  });

  it('spotlight needs no cell, filter never shows shapes', () => {
    expect(state('spotlight', -1, -1).shapesEnabled).toBe(false);
    expect(state('spotlight', -1, 1)).toEqual({ hint: 'Spotlight: pick a shape.', shapesEnabled: true });
    expect(state('filter', 40, 1)).toEqual({ hint: 'Filter: pick a colour.', shapesEnabled: false });
  });
});
