// Singles-only solver. It knows two techniques:
//   naked single  - a cell with only one possible symbol;
//   hidden single - a row, column or box where a symbol has only one possible cell.
// setMoves picks which of these the solver may use: all singles, hidden singles only, or
// box moves only (a symbol with only one possible cell in its box, the move play is built around).
// Candidates are bitmasks split into two 18-bit halves (symbols 0-17 and 18-35),
// so every operation stays in 32-bit integer arithmetic.

import { CELLS, N, UNITS, cellUnits, unitCells } from './grid';

const HALF = 18;
const FULL = (1 << HALF) - 1;

export function popcount(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

const lowBitIndex = (x: number) => 31 - Math.clz32(x & -x);

/**
 * Which moves a solve may use:
 *   singles - naked and hidden singles in rows, columns and boxes;
 *   hidden  - hidden singles in rows, columns and boxes, no naked singles;
 *   box     - hidden singles in boxes only.
 */
export type Moves = 'singles' | 'hidden' | 'box';

export type SolveResult = 'solved' | 'stuck' | 'contradiction' | 'reached';

export interface Single {
  cell: number;
  symbol: number;
  kind: 'naked' | 'hidden';
}

export class SinglesSolver {
  readonly board = new Int8Array(CELLS);
  private readonly usedLo = new Int32Array(UNITS);
  private readonly usedHi = new Int32Array(UNITS);
  private readonly unitFilled = new Int8Array(UNITS);
  private readonly empties = new Int16Array(CELLS);
  private nEmpty = 0;
  /** Number of singles placed by the last solve call. */
  steps = 0;
  /** Which techniques solve() may use. Both are on for real play; tests switch one off. */
  naked = true;
  hidden = true;
  /** Look for hidden singles in boxes only, not rows or columns. */
  boxOnly = false;

  /** Allow only the given kind of moves in solve(). New solvers allow all singles. */
  setMoves(moves: Moves): this {
    this.naked = moves === 'singles';
    this.hidden = true;
    this.boxOnly = moves === 'box';
    return this;
  }

  load(board: ArrayLike<number>): this {
    this.usedLo.fill(0);
    this.usedHi.fill(0);
    this.unitFilled.fill(0);
    this.nEmpty = 0;
    for (let i = 0; i < CELLS; i++) {
      const v = board[i];
      this.board[i] = v;
      if (v < 0) this.empties[this.nEmpty++] = i;
      else this.mark(i, v);
    }
    return this;
  }

  private mark(i: number, s: number) {
    const lo = s < HALF ? 1 << s : 0;
    const hi = s < HALF ? 0 : 1 << (s - HALF);
    for (let k = 0; k < 3; k++) {
      const u = cellUnits[i * 3 + k];
      this.usedLo[u] |= lo;
      this.usedHi[u] |= hi;
      this.unitFilled[u]++;
    }
  }

  place(i: number, s: number) {
    this.board[i] = s;
    this.mark(i, s);
  }

  candLo(i: number): number {
    const b = i * 3;
    const u = this.usedLo;
    return ~(u[cellUnits[b]] | u[cellUnits[b + 1]] | u[cellUnits[b + 2]]) & FULL;
  }

  candHi(i: number): number {
    const b = i * 3;
    const u = this.usedHi;
    return ~(u[cellUnits[b]] | u[cellUnits[b + 1]] | u[cellUnits[b + 2]]) & FULL;
  }

  /** Is symbol s still possible in empty cell i? */
  allows(i: number, s: number): boolean {
    return s < HALF ? (this.candLo(i) >> s) & 1 ? true : false : (this.candHi(i) >> (s - HALF)) & 1 ? true : false;
  }

  /** Symbols still possible in cell i, as a list. */
  candidates(i: number): number[] {
    const out: number[] = [];
    if (this.board[i] >= 0) return out;
    const lo = this.candLo(i);
    const hi = this.candHi(i);
    for (let s = 0; s < HALF; s++) if ((lo >> s) & 1) out.push(s);
    for (let s = 0; s < HALF; s++) if ((hi >> s) & 1) out.push(s + HALF);
    return out;
  }

  /**
   * Fill cells with singles until the board is full or no single remains.
   * If stopCell is given, return 'reached' as soon as that cell is filled.
   */
  solve(stopCell = -1): SolveResult {
    const board = this.board;
    this.steps = 0;
    for (;;) {
      let progress = false;

      // Naked singles, compacting the list of empty cells as we go.
      // With naked singles off, this pass still checks for dead cells.
      let w = 0;
      for (let k = 0; k < this.nEmpty; k++) {
        const i = this.empties[k];
        if (board[i] >= 0) continue;
        const lo = this.candLo(i);
        const hi = this.candHi(i);
        if ((lo | hi) === 0) return 'contradiction';
        if (!this.naked) {
          this.empties[w++] = i;
          continue;
        }
        if (hi === 0 && (lo & (lo - 1)) === 0) {
          this.place(i, lowBitIndex(lo));
        } else if (lo === 0 && (hi & (hi - 1)) === 0) {
          this.place(i, lowBitIndex(hi) + HALF);
        } else {
          this.empties[w++] = i;
          continue;
        }
        this.steps++;
        progress = true;
        if (i === stopCell) return 'reached';
      }
      this.nEmpty = w;
      if (w === 0) return 'solved';

      // Hidden singles. Boxes are units 72-107.
      for (let u = this.boxOnly ? 2 * N : 0; u < UNITS && this.hidden; u++) {
        if (this.unitFilled[u] === N) continue;
        let onceLo = 0, twiceLo = 0, onceHi = 0, twiceHi = 0;
        const base = u * N;
        for (let k = 0; k < N; k++) {
          const i = unitCells[base + k];
          if (board[i] >= 0) continue;
          const lo = this.candLo(i);
          const hi = this.candHi(i);
          twiceLo |= onceLo & lo;
          onceLo |= lo;
          twiceHi |= onceHi & hi;
          onceHi |= hi;
        }
        // A missing symbol with nowhere to go means the board is broken.
        if ((~this.usedLo[u] & FULL & ~onceLo) | (~this.usedHi[u] & FULL & ~onceHi)) return 'contradiction';
        let hidLo = onceLo & ~twiceLo;
        let hidHi = onceHi & ~twiceHi;
        while (hidLo | hidHi) {
          let s: number;
          if (hidLo) {
            s = lowBitIndex(hidLo);
            hidLo &= hidLo - 1;
          } else {
            s = lowBitIndex(hidHi) + HALF;
            hidHi &= hidHi - 1;
          }
          for (let k = 0; k < N; k++) {
            const i = unitCells[base + k];
            if (board[i] < 0 && this.allows(i, s)) {
              this.place(i, s);
              this.steps++;
              progress = true;
              if (i === stopCell) return 'reached';
              break;
            }
          }
        }
      }
      if (!progress) return 'stuck';
    }
  }

  /** Every single available on the loaded board right now, without placing any. */
  findSingles(): Single[] {
    const out: Single[] = [];
    const seen = new Set<number>();
    for (let k = 0; k < this.nEmpty; k++) {
      const i = this.empties[k];
      const lo = this.candLo(i);
      const hi = this.candHi(i);
      if (popcount(lo) + popcount(hi) === 1) {
        out.push({ cell: i, symbol: lo ? lowBitIndex(lo) : lowBitIndex(hi) + HALF, kind: 'naked' });
        seen.add(i);
      }
    }
    for (let u = 0; u < UNITS; u++) {
      if (this.unitFilled[u] === N) continue;
      let onceLo = 0, twiceLo = 0, onceHi = 0, twiceHi = 0;
      for (let k = 0; k < N; k++) {
        const i = unitCells[u * N + k];
        if (this.board[i] >= 0) continue;
        const lo = this.candLo(i);
        const hi = this.candHi(i);
        twiceLo |= onceLo & lo;
        onceLo |= lo;
        twiceHi |= onceHi & hi;
        onceHi |= hi;
      }
      let hidLo = onceLo & ~twiceLo;
      let hidHi = onceHi & ~twiceHi;
      while (hidLo | hidHi) {
        let s: number;
        if (hidLo) {
          s = lowBitIndex(hidLo);
          hidLo &= hidLo - 1;
        } else {
          s = lowBitIndex(hidHi) + HALF;
          hidHi &= hidHi - 1;
        }
        for (let k = 0; k < N; k++) {
          const i = unitCells[u * N + k];
          if (this.board[i] < 0 && this.allows(i, s)) {
            if (!seen.has(i)) {
              out.push({ cell: i, symbol: s, kind: 'hidden' });
              seen.add(i);
            }
            break;
          }
        }
      }
    }
    return out;
  }
}

/** Convenience: can a singles-only solver finish this board? */
export function singlesSolve(board: ArrayLike<number>): { result: SolveResult; board: Int8Array; steps: number } {
  const s = new SinglesSolver().load(board);
  const result = s.solve();
  return { result, board: Int8Array.from(s.board), steps: s.steps };
}
