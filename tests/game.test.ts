import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { generate, patternGrid } from '../src/core/generator';
import { CELLS, N, boxOf, cellAt, colOf, rowOf } from '../src/core/grid';
import { range } from '../src/core/rng';
import { Game, rewardPoints } from '../src/game/state';

const puzzle = generate('game-tests', { targetGivenShare: 0.6 });
const fresh = () => Game.fromPuzzle(puzzle, 0.6);
const emptyCells = (g: Game) => range(CELLS).filter((i) => g.board[i] < 0);
const wrongFor = (g: Game, i: number) => (g.solution[i] + 1) % N;

/** A game on the pattern grid with only the listed cells empty. */
function gameWithGaps(cells: number[]): Game {
  const solution = patternGrid();
  const givens = Int8Array.from(solution);
  for (const c of cells) givens[c] = -1;
  return new Game('custom', 1, givens, solution);
}

describe('placement', () => {
  it('accepts the right symbol', () => {
    const g = fresh();
    const c = emptyCells(g)[0];
    const r = g.place(c, g.solution[c]);
    expect(r.ok).toBe(true);
    expect(g.board[c]).toBe(g.solution[c]);
    expect(g.streak).toBe(1);
  });

  it('bounces a wrong symbol: nothing placed, streak reset, no other penalty', () => {
    const g = fresh();
    const [a, b, c] = emptyCells(g);
    g.place(a, g.solution[a]);
    g.place(b, g.solution[b]);
    const before = { charges: g.charges, points: g.points, filled: g.filled, best: g.bestStreak };
    expect(g.place(c, wrongFor(g, c))).toEqual({ ok: false, reason: 'wrong' });
    expect(g.board[c]).toBe(-1);
    expect(g.streak).toBe(0);
    expect(g.mistakes).toBe(1);
    expect({ charges: g.charges, points: g.points, filled: g.filled, best: g.bestStreak }).toEqual(before);
  });

  it('refuses a filled cell without touching the streak', () => {
    const g = fresh();
    const given = range(CELLS).find((i) => g.isGiven[i])!;
    const c = emptyCells(g)[0];
    g.place(c, g.solution[c]);
    expect(g.place(given, g.solution[given])).toEqual({ ok: false, reason: 'filled' });
    expect(g.streak).toBe(1);
  });
});

describe('charge meter', () => {
  const m = config.meter;
  const expectedPoints = (streak: number) => 1 + Math.min(m.maxStreakBonus, Math.max(0, streak - m.streakStart) * m.streakBonusPerStep);

  it('follows the configured formula placement by placement', () => {
    const g = fresh();
    g.charges = 0;
    let points = 0;
    let charges = 0;
    const cells = emptyCells(g).slice(0, 40);
    cells.forEach((c, k) => {
      const r = g.place(c, g.solution[c]);
      points += expectedPoints(k + 1) + (r.ok ? rewardPoints(r.rewards) : 0);
      let earned = 0;
      while (points >= m.pointsPerCharge) {
        if (charges >= m.maxCharges) {
          points = Math.min(points, m.pointsPerCharge);
          break;
        }
        points -= m.pointsPerCharge;
        charges++;
        earned++;
      }
      expect(r.ok && r.chargesEarned).toBe(earned);
      expect(g.points).toBeCloseTo(points, 10);
      expect(g.charges).toBe(charges);
    });
  });

  it('earns one charge every pointsPerCharge placements without a streak bonus', () => {
    const g = fresh();
    g.charges = 0;
    let bonus = 0;
    for (const c of emptyCells(g).slice(0, m.pointsPerCharge * 2)) {
      // Break the streak before each correct placement.
      g.place(c, wrongFor(g, c));
      const r = g.place(c, g.solution[c]);
      if (r.ok) bonus += rewardPoints(r.rewards);
    }
    expect(g.charges).toBe(Math.floor((m.pointsPerCharge * 2 + bonus) / m.pointsPerCharge));
  });

  it('earns faster on a streak', () => {
    const steady = fresh();
    const streaky = fresh();
    steady.charges = streaky.charges = 0;
    for (const c of emptyCells(steady).slice(0, 15)) {
      steady.place(c, wrongFor(steady, c));
      steady.place(c, steady.solution[c]);
      streaky.place(c, streaky.solution[c]);
    }
    const total = (g: Game) => g.charges * m.pointsPerCharge + g.points;
    expect(total(streaky)).toBeGreaterThan(total(steady));
  });

  it('stops at the maximum number of charges', () => {
    const g = fresh();
    g.charges = m.maxCharges;
    for (const c of emptyCells(g).slice(0, 30)) g.place(c, g.solution[c]);
    expect(g.charges).toBe(m.maxCharges);
    expect(g.points).toBeLessThanOrEqual(m.pointsPerCharge);
  });
});

describe('tools', () => {
  it('cost what the config says', () => {
    for (const [tool, cost] of Object.entries(config.tools.cost) as [keyof typeof config.tools.cost, number][]) {
      const g = fresh();
      g.charges = cost;
      expect(g.canAfford(tool)).toBe(true);
      expect(g.spend(tool)).toBe(true);
      expect(g.charges).toBe(0);
      g.charges = cost - 1;
      expect(g.canAfford(tool)).toBe(false);
      expect(g.spend(tool)).toBe(false);
      expect(g.charges).toBe(cost - 1);
    }
  });

  it('starts with the configured charges and the costs from the design doc', () => {
    expect(fresh().charges).toBe(config.meter.startCharges);
    expect(config.tools.cost).toEqual({ xray: 1, spotlight: 2, colourFilter: 2, compass: 3 });
  });

  it('X-ray candidates are the symbols missing from row, column and box', () => {
    const g = fresh();
    for (const i of emptyCells(g).slice(0, 10)) {
      const used = new Set<number>();
      for (let j = 0; j < CELLS; j++)
        if (g.board[j] >= 0 && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) used.add(g.board[j]);
      expect([...g.candidates(i)].sort((a, b) => a - b)).toEqual(range(N).filter((s) => !used.has(s)));
      expect(g.candidates(i).has(g.solution[i])).toBe(true);
    }
  });

  it('Spotlight marks exactly the empty cells where a symbol can go', () => {
    const g = fresh();
    const s = 7;
    const mask = g.spotlight(s);
    for (let i = 0; i < CELLS; i++) {
      const expected = g.board[i] < 0 && g.candidates(i).has(s);
      expect(mask[i] === 1).toBe(expected);
    }
    // Every cell whose answer is s is lit.
    for (let i = 0; i < CELLS; i++) if (g.board[i] < 0 && g.solution[i] === s) expect(mask[i]).toBe(1);
  });

  it('margins list symbols used along a line outside the box', () => {
    const g = gameWithGaps([cellAt(0, 0)]);
    const used = g.usedOutsideBox(0, 0);
    expect(used.size).toBe(30);
    for (let c = 6; c < N; c++) expect(used.has(g.board[cellAt(0, c)])).toBe(true);
  });
});

describe('ready boxes and compass', () => {
  it('a lone empty cell makes only its box ready', () => {
    const cell = cellAt(20, 9);
    const g = gameWithGaps([cell]);
    expect([...g.readyBoxes()]).toEqual([boxOf(cell)]);
    expect(g.compass(0)).toBe(boxOf(cell));
  });

  it('ready boxes are exactly the boxes holding a single', () => {
    // Box 0 and all of row 0 empty: some boxes along row 0 have singles, others may not.
    const gaps = [...range(36).map((k) => cellAt(Math.floor(k / 6), k % 6)), ...range(36).map((c) => cellAt(0, c))];
    const g = gameWithGaps(gaps);
    const fromSingles = new Set(g.singles().map((s) => boxOf(s.cell)));
    expect(g.readyBoxes()).toEqual(fromSingles);
  });

  it('every ready box holds a correct single, and the compass picks the nearest one', () => {
    const g = fresh();
    const ready = g.readyBoxes();
    expect(ready.size).toBeGreaterThan(0);
    for (const s of g.singles()) expect(s.symbol).toBe(g.solution[s.cell]);
    const from = 14;
    const target = g.compass(from);
    expect(ready.has(target)).toBe(true);
    const dist = (b: number) => Math.abs(Math.floor(b / 6) - Math.floor(from / 6)) + Math.abs((b % 6) - (from % 6));
    for (const b of ready) expect(dist(target)).toBeLessThanOrEqual(dist(b));
  });

  it('readiness updates after a placement', () => {
    const a = cellAt(3, 3);
    const g = gameWithGaps([a]);
    g.place(a, g.solution[a]);
    expect(g.readyBoxes().size).toBe(0);
    expect(g.compass(0)).toBe(-1);
  });
});

describe('completions and collections', () => {
  it('one placement that finishes a box, its row and its column is a combo of three', () => {
    const cell = cellAt(13, 22);
    const other = cellAt(30, 1); // elsewhere, so the puzzle is not solved by the combo
    const g = gameWithGaps([cell, other]);
    const r = g.place(cell, g.solution[cell]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.completions).toHaveLength(3);
    expect(r.completions[0]).toEqual({ kind: 'box', index: boxOf(cell) });
    expect(r.completions).toContainEqual({ kind: 'row', index: 13 });
    expect(r.completions).toContainEqual({ kind: 'column', index: 22 });
    expect(r.solved).toBe(false);
  });

  it('finishing only a row is a single completion', () => {
    const a = cellAt(4, 0);
    const b = cellAt(5, 0); // same box and column, different row
    const g = gameWithGaps([a, b]);
    const r = g.place(a, g.solution[a]);
    expect(r.ok && r.completions).toEqual([{ kind: 'row', index: 4 }]);
  });

  it('placing the 36th copy of a symbol collects it', () => {
    const a = cellAt(0, 0);
    const b = cellAt(1, 0);
    const g = gameWithGaps([a, b]);
    expect(g.isCollected(g.solution[a])).toBe(false);
    const r = g.place(a, g.solution[a]);
    expect(r.ok && r.collected).toBe(g.solution[a]);
    const r2 = g.place(b, g.solution[b]);
    expect(r2.ok && r2.solved).toBe(true);
  });

  it('solves to the end with each box completed exactly once', () => {
    const g = fresh();
    const boxes = new Set<number>();
    let last;
    for (const c of emptyCells(g)) {
      last = g.place(c, g.solution[c]);
      if (last.ok) for (const x of last.completions) if (x.kind === 'box') {
        expect(boxes.has(x.index)).toBe(false);
        boxes.add(x.index);
      }
    }
    expect(last && last.ok && last.solved).toBe(true);
    expect(g.completedLines().rows.every(Boolean)).toBe(true);
  });
});

describe('saving', () => {
  it('round-trips board, givens, meter and stats through JSON', () => {
    const g = fresh();
    const [a, b] = emptyCells(g);
    g.place(a, g.solution[a]);
    g.place(b, wrongFor(g, b));
    g.charges = 5;
    g.points = 1.75;
    const h = Game.fromSave(JSON.parse(JSON.stringify(g.toSave())));
    expect(Array.from(h.board)).toEqual(Array.from(g.board));
    expect(Array.from(h.givens)).toEqual(Array.from(g.givens));
    expect(Array.from(h.solution)).toEqual(Array.from(g.solution));
    expect(h.isGiven[a]).toBe(0);
    expect({ c: h.charges, p: h.points, s: h.streak, b: h.bestStreak, m: h.mistakes, n: h.placements, seed: h.seed, share: h.share })
      .toEqual({ c: 5, p: 1.75, s: 0, b: 1, m: 1, n: 1, seed: g.seed, share: g.share });
  });

  it('stores the board compactly (one character per cell)', () => {
    const d = fresh().toSave();
    expect(d.board).toHaveLength(CELLS);
    expect(d.givens).toHaveLength(CELLS);
  });
});
