// What the picker offers and what the hint says, worked out from one place so the two
// always agree. Pure, so it can be tested without a DOM.

export type Mode = 'place' | 'spotlight' | 'filter';

export interface PickerInput {
  mode: Mode;
  /** Selected empty cell, or -1. */
  selected: number;
  /** Picked colour, or -1. */
  pickColour: number;
}

export interface PickerState {
  hint: string;
  /** Can a shape be tapped right now? */
  shapesEnabled: boolean;
}

export function pickerState({ mode, selected, pickColour }: PickerInput): PickerState {
  if (mode === 'spotlight') {
    return pickColour < 0
      ? { hint: 'Spotlight: pick a colour, then a shape.', shapesEnabled: false }
      : { hint: 'Spotlight: pick a shape.', shapesEnabled: true };
  }
  if (mode === 'filter') return { hint: 'Filter: pick a colour.', shapesEnabled: false };
  if (selected < 0) {
    return pickColour < 0
      ? { hint: 'Tap an empty cell, then pick a colour and a shape.', shapesEnabled: false }
      : { hint: 'Tap an empty cell, then pick a shape.', shapesEnabled: false };
  }
  return pickColour < 0
    ? { hint: 'Pick a colour.', shapesEnabled: false }
    : { hint: 'Pick a shape.', shapesEnabled: true };
}
