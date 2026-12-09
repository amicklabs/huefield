// What one margin square of the box close-up draws, in its 600x600 viewBox. Pure, so it can
// be tested without a DOM.
//
// The square shows the symbols its full board row or column already uses outside the box:
// - nothing picked: all 36 as a 6x6 grid, a row per colour and a column per shape;
// - a colour picked: only that colour's six shapes, 3 across and 2 down, as big as six fit;
// - a shape picked (no colour): the same, with that shape's six colours;
// - a colour and a shape picked: that one symbol, filling most of the square, or nothing.
// Each symbol keeps a fixed slot, so a given shape (or colour) is always in the same place.
// A slot the line hasn't used yet shows a faint dot; the single-symbol square shows nothing.

import { BOX, symbolOf } from '../core/grid';

export const MARGIN_VIEW = 600;

export interface MarginSlot {
  /** The symbol this slot stands for. */
  symbol: number;
  /** Has the line used it? Unused slots draw a faint dot. */
  used: boolean;
  /** Top-left corner and side of the slot, in viewBox units. */
  x: number;
  y: number;
  size: number;
}

export type MarginMode = 'all' | 'colour' | 'shape' | 'symbol';

export interface MarginLayout {
  mode: MarginMode;
  slots: MarginSlot[];
}

/** Six slots, 3 across and 2 down, centred in the square: the largest six equal squares fit. */
const SIX = MARGIN_VIEW / 3;
const sixSlot = (k: number) => ({ x: (k % 3) * SIX, y: MARGIN_VIEW / 2 - SIX + ((k / 3) | 0) * SIX, size: SIX });

/** The single symbol fills the square, less a small inset. */
const ONE_INSET = 30;

export function marginLayout(used: ReadonlySet<number>, pickColour: number, pickShape: number): MarginLayout {
  if (pickColour >= 0 && pickShape >= 0) {
    const s = symbolOf(pickColour, pickShape);
    if (!used.has(s)) return { mode: 'symbol', slots: [] };
    return { mode: 'symbol', slots: [{ symbol: s, used: true, x: ONE_INSET, y: ONE_INSET, size: MARGIN_VIEW - 2 * ONE_INSET }] };
  }
  if (pickColour >= 0 || pickShape >= 0) {
    const slots: MarginSlot[] = [];
    for (let k = 0; k < BOX; k++) {
      const s = pickColour >= 0 ? symbolOf(pickColour, k) : symbolOf(k, pickShape);
      slots.push({ symbol: s, used: used.has(s), ...sixSlot(k) });
    }
    return { mode: pickColour >= 0 ? 'colour' : 'shape', slots };
  }
  const cell = MARGIN_VIEW / BOX;
  const slots: MarginSlot[] = [];
  for (let colour = 0; colour < BOX; colour++)
    for (let shape = 0; shape < BOX; shape++) {
      const s = symbolOf(colour, shape);
      slots.push({ symbol: s, used: used.has(s), x: shape * cell, y: colour * cell, size: cell });
    }
  return { mode: 'all', slots };
}
