// What the Cross view marks while a symbol is being checked in a box. Pure, so it can be
// tested without a DOM.
//
// The marks are the facts behind cross-hatching: every placed copy of the symbol in the box's
// band (the 6 boxes sharing its rows) and stack (the 6 boxes sharing its columns), the box's
// rows and columns those copies already fill, and the box's empty cells on those lines. The
// last set is exactly what the box check greys in the close-up, so the two views agree. The
// check is only offered for a symbol the box is missing.

import { BOX, N, boxOf, cellAt } from '../core/grid';

export interface CrossHighlight {
  symbol: number;
  /** Cells in the band or stack holding the symbol, in board order. */
  copies: number[];
  /** Board rows of the box that already hold the symbol somewhere along the full row. */
  rows: number[];
  /** Board columns of the box that already hold the symbol somewhere along the full column. */
  cols: number[];
  /** Empty cells of the box on one of those rows or columns: where the symbol can't go. */
  ruledOut: number[];
}

export function crossHighlight(board: ArrayLike<number>, box: number, symbol: number): CrossHighlight {
  const r0 = ((box / BOX) | 0) * BOX;
  const c0 = (box % BOX) * BOX;
  const copies: number[] = [];
  const rowSet = new Set<number>();
  const colSet = new Set<number>();
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const inBand = r >= r0 && r < r0 + BOX;
      const inStack = c >= c0 && c < c0 + BOX;
      if (!inBand && !inStack) continue;
      const i = cellAt(r, c);
      if (board[i] !== symbol) continue;
      copies.push(i);
      if (inBand) rowSet.add(r);
      if (inStack) colSet.add(c);
    }
  }
  const ruledOut: number[] = [];
  for (let r = r0; r < r0 + BOX; r++) {
    for (let c = c0; c < c0 + BOX; c++) {
      const i = cellAt(r, c);
      if (board[i] < 0 && (rowSet.has(r) || colSet.has(c))) ruledOut.push(i);
    }
  }
  const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);
  return { symbol, copies, rows: sorted(rowSet), cols: sorted(colSet), ruledOut };
}

/** Is cell i in box b's band or stack? */
export function inCross(i: number, b: number): boolean {
  const x = boxOf(i);
  return ((x / BOX) | 0) === ((b / BOX) | 0) || x % BOX === b % BOX;
}
