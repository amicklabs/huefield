// Geometry of the 36x36 grid: 6x6 boxes, 36 symbols.
// A symbol s is colour Math.floor(s / 6) and shape s % 6.

export const BOX = 6;
export const N = 36;
export const CELLS = N * N;
export const UNITS = 3 * N; // rows 0..35, columns 36..71, boxes 72..107

export const rowOf = (i: number) => (i / N) | 0;
export const colOf = (i: number) => i % N;
export const boxOf = (i: number) => ((rowOf(i) / BOX) | 0) * BOX + ((colOf(i) / BOX) | 0);
export const cellAt = (r: number, c: number) => r * N + c;
export const colourOf = (s: number) => (s / BOX) | 0;
export const shapeOf = (s: number) => s % BOX;
export const symbolOf = (colour: number, shape: number) => colour * BOX + shape;

/** First cell (top-left) of box b. */
export const boxOrigin = (b: number) => cellAt(((b / BOX) | 0) * BOX, (b % BOX) * BOX);

/** unitCells[u * 36 + k] is the k-th cell of unit u. */
export const unitCells = new Int16Array(UNITS * N);
/** cellUnits[i * 3 + 0..2] are the row, column and box units of cell i. */
export const cellUnits = new Int16Array(CELLS * 3);

for (let r = 0; r < N; r++) {
  for (let c = 0; c < N; c++) {
    const i = cellAt(r, c);
    const b = boxOf(i);
    const k = (r % BOX) * BOX + (c % BOX);
    unitCells[r * N + c] = i;
    unitCells[(N + c) * N + r] = i;
    unitCells[(2 * N + b) * N + k] = i;
    cellUnits[i * 3] = r;
    cellUnits[i * 3 + 1] = N + c;
    cellUnits[i * 3 + 2] = 2 * N + b;
  }
}

/** Check that a full or partial board breaks no rule. Empty cells are -1. */
export function isConsistent(board: ArrayLike<number>): boolean {
  for (let u = 0; u < UNITS; u++) {
    let seen = 0n;
    for (let k = 0; k < N; k++) {
      const v = board[unitCells[u * N + k]];
      if (v < 0) continue;
      if (v >= N) return false;
      const bit = 1n << BigInt(v);
      if (seen & bit) return false;
      seen |= bit;
    }
  }
  return true;
}

export function isComplete(board: ArrayLike<number>): boolean {
  for (let i = 0; i < CELLS; i++) if (board[i] < 0) return false;
  return isConsistent(board);
}

/**
 * Symbols not yet placed anywhere in unit u, in symbol order (so grouped by colour).
 * Empty cells are -1.
 */
export function missingInUnit(board: ArrayLike<number>, u: number): number[] {
  const seen = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const v = board[unitCells[u * N + k]];
    if (v >= 0) seen[v] = 1;
  }
  const out: number[] = [];
  for (let s = 0; s < N; s++) if (!seen[s]) out.push(s);
  return out;
}
