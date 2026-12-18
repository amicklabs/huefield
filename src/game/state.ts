// Game state and rules: placements, the streak, completions, the board reads behind the
// help, and saving.

import { config } from '../config';
import { BOX, CELLS, N, boxOf, boxOrigin, cellUnits, colOf, missingInUnit, rowOf, unitCells } from '../core/grid';
import type { Puzzle } from '../core/generator';
import { SinglesSolver, type Single } from '../core/solver';

export interface Completion {
  kind: 'box' | 'row' | 'column';
  index: number;
}

/** A box with moves findable by simple scanning, and how many. */
export interface BoxMoves {
  box: number;
  /** Empty cells in the box that a naked or hidden single fills right now. */
  moves: number;
}

/**
 * What an empty cell offers: the symbols it could hold, and whether one of them
 * is sure. A sure move is one a naked or hidden single finds.
 */
export type CellHelp =
  /** Only one symbol fits the cell (a naked single). */
  | { kind: 'naked'; candidates: number[] }
  /** Several fit, but one of them has no other place in this unit (a hidden single). */
  | { kind: 'hidden'; candidates: number[]; unit: 'box' | 'row' | 'column' }
  /** Several fit and none is sure yet. */
  | { kind: 'open'; candidates: number[] };

/** A small win between the big celebrations. */
export type Reward =
  /** The 6 cells of a full-grid row or column inside one box are all filled. */
  | { kind: 'segment'; box: number; line: 'row' | 'column'; index: number }
  /** A box reached this share of its empty cells filled. */
  | { kind: 'boxMilestone'; box: number; share: number }
  /** The player's correct placements reached this count. */
  | { kind: 'placements'; count: number };

export type PlaceResult =
  | { ok: false; reason: 'filled' | 'wrong' }
  | {
      ok: true;
      completions: Completion[];
      rewards: Reward[];
      collected: number | null;
      solved: boolean;
    };

/**
 * The saved game. Saves written before the charge meter was removed also carry `charges` and
 * `points`; they load fine and the extra fields are dropped on the next save. `boxOnly` is
 * written only for box-only puzzles, so older saves and default games look the same as before.
 */
export interface SaveData {
  v: 1;
  seed: string;
  share: number;
  /** The puzzle was built to be solvable with box moves alone. */
  boxOnly?: boolean;
  givens: string;
  solution: string;
  board: string;
  /** Older saves don't record which cell the player filled last. */
  lastCell?: number;
  streak: number;
  bestStreak: number;
  placements: number;
  mistakes: number;
}

const enc = (b: ArrayLike<number>) => Array.from(b, (v) => (v < 0 ? '.' : v.toString(36))).join('');
const dec = (s: string) => Int8Array.from(s, (ch) => (ch === '.' ? -1 : parseInt(ch, 36)));

/** Lit streak pips: one per correct placement in a row, staying full past the last pip. */
export function streakPips(streak: number, pips: number = config.streak.pips): number {
  return Math.max(0, Math.min(pips, streak));
}

export class Game {
  readonly board: Int8Array;
  readonly isGiven: Uint8Array;
  lastCell = -1;
  /** Correct placements in a row. A wrong one resets it. It feeds nothing. */
  streak = 0;
  bestStreak = 0;
  placements = 0;
  mistakes = 0;
  private readonly solver = new SinglesSolver();
  private singlesCache: Single[] | null = null;

  constructor(
    readonly seed: string,
    readonly share: number,
    readonly givens: Int8Array,
    readonly solution: Int8Array,
    readonly boxOnly = false,
  ) {
    this.board = Int8Array.from(givens);
    this.isGiven = Uint8Array.from(givens, (v) => (v >= 0 ? 1 : 0));
  }

  static fromPuzzle(p: Puzzle, share: number, boxOnly = false): Game {
    return new Game(p.seed, share, p.givens, p.solution, boxOnly);
  }

  get filled(): number {
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (this.board[i] >= 0) n++;
    return n;
  }

  get solved(): boolean {
    return this.filled === CELLS;
  }

  unitFilled(u: number): number {
    let n = 0;
    for (let k = 0; k < N; k++) if (this.board[unitCells[u * N + k]] >= 0) n++;
    return n;
  }

  boxFilled(b: number): number {
    return this.unitFilled(2 * N + b);
  }

  isUnitComplete(u: number): boolean {
    return this.unitFilled(u) === N;
  }

  symbolCount(s: number): number {
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (this.board[i] === s) n++;
    return n;
  }

  isCollected(s: number): boolean {
    return this.symbolCount(s) === N;
  }

  place(cell: number, symbol: number): PlaceResult {
    if (this.board[cell] >= 0) return { ok: false, reason: 'filled' };
    if (this.solution[cell] !== symbol) {
      // Bounce back: nothing is placed, only the streak resets.
      this.streak = 0;
      this.mistakes++;
      return { ok: false, reason: 'wrong' };
    }
    this.board[cell] = symbol;
    this.lastCell = cell;
    this.singlesCache = null;
    this.placements++;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);

    const completions: Completion[] = [];
    const kinds = ['row', 'column', 'box'] as const;
    for (let k = 0; k < 3; k++) {
      const u = cellUnits[cell * 3 + k];
      if (this.isUnitComplete(u)) completions.push({ kind: kinds[k], index: u - k * N });
    }
    // Box completions first: they're the levels on the map.
    completions.sort((a, b) => (a.kind === 'box' ? -1 : 0) - (b.kind === 'box' ? -1 : 0));
    return {
      ok: true,
      completions,
      rewards: this.rewardsFor(cell, completions),
      collected: this.isCollected(symbol) ? symbol : null,
      solved: this.solved,
    };
  }

  /** Givens in box b: the cells the player never has to fill. */
  boxGivens(b: number): number {
    let n = 0;
    for (let k = 0; k < N; k++) if (this.isGiven[unitCells[(2 * N + b) * N + k]]) n++;
    return n;
  }

  /** A segment counts once it is full and the player filled enough of it. */
  private segmentEarned(cells: number[]): boolean {
    let played = 0;
    for (const i of cells) {
      if (this.board[i] < 0) return false;
      if (!this.isGiven[i]) played++;
    }
    return played >= config.rewards.segment.minPlayerCells;
  }

  /**
   * Small wins earned by the placement just made in `cell`. A placement that completes a
   * row, column or box already gets a celebration, so box rewards are skipped for it.
   */
  private rewardsFor(cell: number, completions: Completion[]): Reward[] {
    const r = config.rewards;
    const out: Reward[] = [];
    const box = boxOf(cell);
    if (!completions.length) {
      if (r.segment.enabled) {
        const o = boxOrigin(box);
        const row = rowOf(cell);
        const col = colOf(cell);
        const rowCells: number[] = [];
        const colCells: number[] = [];
        for (let k = 0; k < BOX; k++) {
          rowCells.push(row * N + colOf(o) + k);
          colCells.push((rowOf(o) + k) * N + col);
        }
        if (this.segmentEarned(rowCells)) out.push({ kind: 'segment', box, line: 'row', index: row });
        if (this.segmentEarned(colCells)) out.push({ kind: 'segment', box, line: 'column', index: col });
      }
      const givens = this.boxGivens(box);
      const toFill = N - givens;
      const done = this.boxFilled(box) - givens;
      for (const share of r.boxMilestones) {
        // Fires on the placement that first reaches the share, and never twice.
        if (done === Math.ceil(share * toFill) && done < toFill) out.push({ kind: 'boxMilestone', box, share });
      }
    }
    const n = this.placements;
    if ((r.placementsAt as readonly number[]).includes(n) || (r.placementsEvery > 0 && n % r.placementsEvery === 0)) {
      out.push({ kind: 'placements', count: n });
    }
    return out;
  }

  /** Singles available on the current board (cached until the next placement). */
  singles(): Single[] {
    if (!this.singlesCache) this.singlesCache = this.solver.load(this.board).findSingles();
    return this.singlesCache;
  }

  /** Boxes that contain a move findable by simple scanning. */
  readyBoxes(): Set<number> {
    return new Set(this.singles().map((s) => boxOf(s.cell)));
  }

  /** Moves available in box b right now. */
  movesIn(b: number): number {
    let n = 0;
    for (const s of this.singles()) if (boxOf(s.cell) === b) n++;
    return n;
  }

  /**
   * Every box with a move, best first: most moves, then nearest to finished
   * (finishing a box is the bigger reward), then map order.
   */
  rankedBoxes(): BoxMoves[] {
    const moves = new Array<number>(N).fill(0);
    for (const s of this.singles()) moves[boxOf(s.cell)]++;
    const out: BoxMoves[] = [];
    for (let b = 0; b < N; b++) if (moves[b]) out.push({ box: b, moves: moves[b] });
    const filled = (b: number) => this.boxFilled(b);
    return out.sort((x, y) => y.moves - x.moves || filled(y.box) - filled(x.box) || x.box - y.box);
  }

  /** The few best boxes: the top of the ranking, which the sure-move line points to. */
  bestBoxes(count: number = config.map.bestBoxes): Set<number> {
    return new Set(this.rankedBoxes().slice(0, count).map((r) => r.box));
  }

  /**
   * Nearest box (in box steps) to `from` that holds any move, or -1 if none.
   * It looks at every box with a move, not only the few best ones, and
   * breaks ties by the ranking.
   */
  compass(from: number): number {
    let best = -1;
    let bestD = Infinity;
    for (const { box: b } of this.rankedBoxes()) {
      const d = Math.abs(((b / BOX) | 0) - ((from / BOX) | 0)) + Math.abs((b % BOX) - (from % BOX));
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  /**
   * The box to send the player to when box `from` has no sure move: the nearest of the
   * best boxes (`bestBoxes`), so it points where the work is richest, ties going
   * to the better-ranked box. -1 if `from` has a sure move or no box has one.
   */
  pointerBox(from: number, count: number = config.map.bestBoxes): number {
    if (this.movesIn(from)) return -1;
    let best = -1;
    let bestD = Infinity;
    for (const { box: b } of this.rankedBoxes().slice(0, count)) {
      const d = Math.abs(((b / BOX) | 0) - ((from / BOX) | 0)) + Math.abs((b % BOX) - (from % BOX));
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  /**
   * What an empty cell could hold and whether it is solvable now, or null for a filled cell.
   * A hidden single is looked for in the box first, then the board row, then the board column,
   * since the box is what the player is looking at.
   */
  cellHelp(cell: number): CellHelp | null {
    if (this.board[cell] >= 0) return null;
    const sv = this.solver.load(this.board);
    const candidates = sv.candidates(cell);
    if (candidates.length === 1) return { kind: 'naked', candidates };
    const units = [
      { unit: 'box' as const, u: cellUnits[cell * 3 + 2] },
      { unit: 'row' as const, u: cellUnits[cell * 3] },
      { unit: 'column' as const, u: cellUnits[cell * 3 + 1] },
    ];
    for (const { unit, u } of units) {
      for (const s of candidates) {
        let elsewhere = false;
        for (let k = 0; k < N && !elsewhere; k++) {
          const i = unitCells[u * N + k];
          if (i !== cell && this.board[i] < 0 && sv.allows(i, s)) elsewhere = true;
        }
        if (!elsewhere) return { kind: 'hidden', candidates, unit };
      }
    }
    return { kind: 'open', candidates };
  }

  /** Symbols still possible in an empty cell, given only what's placed. */
  candidates(cell: number): Set<number> {
    return new Set(this.solver.load(this.board).candidates(cell));
  }

  /** Symbols box b still needs, in symbol order (so grouped by colour). */
  boxMissing(b: number): number[] {
    return missingInUnit(this.board, 2 * N + b);
  }

  /** Is symbol s already placed in box b? */
  boxHas(b: number, s: number): boolean {
    for (let k = 0; k < N; k++) if (this.board[unitCells[(2 * N + b) * N + k]] === s) return true;
    return false;
  }

  /**
   * The box check: for a symbol box b is missing, which of its empty cells are crossed
   * off because the cell's full row or column already has that symbol, and which are left.
   * If the box already has the symbol, every empty cell is crossed off.
   */
  boxCheck(b: number, s: number): { open: number[]; crossed: number[] } {
    const open: number[] = [];
    const crossed: number[] = [];
    const has = this.boxHas(b, s);
    const sv = this.solver.load(this.board);
    for (let k = 0; k < N; k++) {
      const i = unitCells[(2 * N + b) * N + k];
      if (this.board[i] >= 0) continue;
      (!has && sv.allows(i, s) ? open : crossed).push(i);
    }
    return { open, crossed };
  }

  /** Symbols used in unit u outside the given box. */
  usedOutsideBox(u: number, box: number): Set<number> {
    const out = new Set<number>();
    for (let k = 0; k < N; k++) {
      const i = unitCells[u * N + k];
      if (boxOf(i) !== box && this.board[i] >= 0) out.add(this.board[i]);
    }
    return out;
  }

  completedLines(): { rows: boolean[]; cols: boolean[] } {
    const rows: boolean[] = [];
    const cols: boolean[] = [];
    for (let k = 0; k < N; k++) {
      rows.push(this.isUnitComplete(k));
      cols.push(this.isUnitComplete(N + k));
    }
    return { rows, cols };
  }

  toSave(): SaveData {
    return {
      v: 1,
      seed: this.seed,
      share: this.share,
      ...(this.boxOnly ? { boxOnly: true } : {}),
      givens: enc(this.givens),
      solution: enc(this.solution),
      board: enc(this.board),
      ...(this.lastCell >= 0 ? { lastCell: this.lastCell } : {}),
      streak: this.streak,
      bestStreak: this.bestStreak,
      placements: this.placements,
      mistakes: this.mistakes,
    };
  }

  static fromSave(d: SaveData): Game {
    const g = new Game(d.seed, d.share, dec(d.givens), dec(d.solution), d.boxOnly === true);
    g.board.set(dec(d.board));
    const last = d.lastCell ?? -1;
    if (Number.isInteger(last) && g.board[last] >= 0 && !g.isGiven[last]) g.lastCell = last;
    g.streak = d.streak;
    g.bestStreak = d.bestStreak;
    g.placements = d.placements;
    g.mistakes = d.mistakes;
    return g;
  }
}
