// What the Map and Cross views dim for the current pick. Pure, so it can be tested without a
// DOM.
//
// In those views no cell is selected, so the picker never places anything. It only shows
// where symbols already sit:
// - a colour picked: every placed symbol of that colour stays bright;
// - a shape picked with no colour: every placed symbol of that shape, in any colour, stays bright;
// - a colour and a shape picked: only the placed copies of that one symbol stay bright.
// Every other cell of the shown boxes, empty or not, dims. Nothing here says where a symbol
// could go; that stays with cheater mode.

import { CELLS, boxOf, colourOf, shapeOf } from '../core/grid';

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

/**
 * The cells to dim for a pick, in board order, among the boxes `shown` lets through. Null when
 * nothing is picked. `keep` names extra cells that stay bright, such as the checked box in the
 * Cross view.
 */
export function pickDim(
  board: ArrayLike<number>,
  pick: Pick,
  shown: (box: number) => boolean = () => true,
  keep: (cell: number) => boolean = () => false,
): number[] | null {
  if (pick.symbol < 0 && pick.colour < 0 && pick.shape < 0) return null;
  const dim: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (!shown(boxOf(i)) || pickMatches(pick, board[i]) || keep(i)) continue;
    dim.push(i);
  }
  return dim;
}

/**
 * The placed symbols that match a pick, among the boxes `shown` lets through and outside
 * `keep`. The boards dim these cells' backgrounds with the rest and redraw only the symbol at
 * full strength, so a match doesn't sit on a bright cell of its own.
 */
export function pickLit(
  board: ArrayLike<number>,
  pick: Pick,
  shown: (box: number) => boolean = () => true,
  keep: (cell: number) => boolean = () => false,
): number[] {
  const lit: number[] = [];
  for (let i = 0; i < CELLS; i++) if (shown(boxOf(i)) && !keep(i) && pickMatches(pick, board[i])) lit.push(i);
  return lit;
}
