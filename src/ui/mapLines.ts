import { BOX, N, boxOf, boxOrigin, cellAt, colOf, rowOf } from '../core/grid';

export interface MapLines {
  /** Rows, 0 to 35, that hold the symbol. */
  rows: Set<number>;
  /** Columns, 0 to 35, that hold the symbol. */
  cols: Set<number>;
  /** Boxes, 0 to 35, that hold the symbol. */
  boxes: Set<number>;
  /** Does some box missing the symbol have a lead? */
  lead: boolean;
}

// Count blanks along one axis before checking the other. A longer line also earns a
// dash if the last placement of this symbol just ruled out one of its blanks.
function promising(board: ArrayLike<number>, start: number, step: number, lastCrossing: number) {
  let gaps = 0;
  for (let k = 0; k < BOX; k++) {
    if (board[start + k * step] >= 0) continue;
    if (k === lastCrossing) return true;
    gaps++;
  }
  return gaps === 1 || gaps === 2;
}

/** `lastCell` is the most recent placement, or -1. */
export function mapLines(board: ArrayLike<number>, symbol: number, lastCell: number): MapLines {
  const rows = new Set<number>();
  const cols = new Set<number>();
  const boxes = new Set<number>();
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== symbol) continue;
    rows.add(rowOf(i));
    cols.add(colOf(i));
    boxes.add(boxOf(i));
  }

  const follow = lastCell >= 0 && board[lastCell] === symbol;
  const lastRow = follow ? rowOf(lastCell) : -1;
  const lastCol = follow ? colOf(lastCell) : -1;
  let lead = false;

  for (let b = 0; b < N && !lead; b++) {
    if (boxes.has(b)) continue;
    const top = rowOf(boxOrigin(b));
    const left = colOf(boxOrigin(b));
    const openRows: number[] = [];
    const openCols: number[] = [];
    for (let k = 0; k < BOX; k++) {
      if (!rows.has(top + k)) openRows.push(top + k);
      if (!cols.has(left + k)) openCols.push(left + k);
    }

    lead = (openRows.length === 1 && promising(board, cellAt(openRows[0], left), 1, lastCol - left)) ||
      (openCols.length === 1 && promising(board, cellAt(top, openCols[0]), N, lastRow - top));
  }

  return { rows, cols, boxes, lead };
}
