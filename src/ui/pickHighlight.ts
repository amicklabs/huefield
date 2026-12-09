// What the Map fades for the current pick. Pure, so it can be tested without a DOM.
//
// On the Map no cell is selected, so the picker never places anything. It only shows where
// symbols already sit:
// - a colour picked: every placed symbol of that colour stays bright;
// - a shape picked with no colour: every placed symbol of that shape, in any colour, stays bright;
// - a colour and a shape picked: only the placed copies of that one symbol stay bright.
// Every other placed symbol fades; backgrounds never change, so an empty cell shows nothing
// either way. Nothing here says where a symbol could go; that stays with cheater mode.

import { CELLS, colourOf, shapeOf } from '../core/grid';

export interface Pick {
  /** Picked colour, or -1. */
  colour: number;
  /** Shape picked with no colour, or -1. */
  shape: number;
  /** Colour and shape picked together, or -1. Wins over the other two. */
  symbol: number;
}

/** Does a placed symbol (or -1 for empty) match the pick? */
export function pickMatches(pick: Pick, v: number): boolean {
  if (v < 0) return false;
  if (pick.symbol >= 0) return v === pick.symbol;
  if (pick.colour >= 0) return colourOf(v) === pick.colour;
  if (pick.shape >= 0) return shapeOf(v) === pick.shape;
  return false;
}

/** The cells to dim for a pick, in board order. Null when nothing is picked. */
export function pickDim(board: ArrayLike<number>, pick: Pick): number[] | null {
  if (pick.symbol < 0 && pick.colour < 0 && pick.shape < 0) return null;
  const dim: number[] = [];
  for (let i = 0; i < CELLS; i++) if (!pickMatches(pick, board[i])) dim.push(i);
  return dim;
}
