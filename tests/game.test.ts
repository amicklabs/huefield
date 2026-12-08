import { describe, expect, it } from 'vitest';
import { config, type ToolId } from '../src/config';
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
  const profiles = ['normal', 'cheater'] as const;
  const tools = Object.keys(config.economy.normal.cost) as ToolId[];

  it('cost what the profile in the config says', () => {
    for (const profile of profiles) {
      for (const tool of tools) {
        const g = Game.fromPuzzle(puzzle, 0.6, profile);
        const cost = config.economy[profile].cost[tool];
        expect(g.cost(tool)).toBe(cost);
        g.charges = cost;
        expect(g.canAfford(tool)).toBe(true);
        expect(g.spend(tool)).toBe(true);
        expect(g.charges).toBe(0);
        g.charges = cost - 1;
        expect(g.canAfford(tool)).toBe(false);
        expect(g.spend(tool)).toBe(false);
        expect(g.charges).toBe(cost - 1);
      }
    }
  });

  it('normal play uses the stricter costs, cheater mode the cheap ones', () => {
    expect(config.economy.normal).toEqual({ startCharges: 3, cost: { spotlight: 2, colourFilter: 2, compass: 3 } });
    expect(config.economy.cheater).toEqual({ startCharges: 6, cost: { spotlight: 1, colourFilter: 1, compass: 2 } });
    for (const tool of tools) expect(config.economy.normal.cost[tool]).toBeGreaterThan(config.economy.cheater.cost[tool]);
  });

  it('a new game starts with its profile\'s charges, normal by default', () => {
    expect(fresh().profile).toBe('normal');
    expect(fresh().charges).toBe(config.economy.normal.startCharges);
    expect(Game.fromPuzzle(puzzle, 0.6, 'cheater').charges).toBe(config.economy.cheater.startCharges);
  });

  it('switching profile mid-game changes costs at once and keeps the charges', () => {
    const g = fresh();
    g.charges = 2;
    expect(g.canAfford('compass')).toBe(false);
    g.profile = 'cheater';
    expect(g.charges).toBe(2);
    expect(g.spend('compass')).toBe(true);
    expect(g.charges).toBe(0);
  });

  it('every start fits on the meter, and cheater mode can try every tool at once', () => {
    for (const profile of profiles) expect(config.economy[profile].startCharges).toBeLessThanOrEqual(config.meter.maxCharges);
    const g = Game.fromPuzzle(puzzle, 0.6, 'cheater');
    for (const tool of tools) expect(g.spend(tool)).toBe(true);
  });

  it('Spotlight is the cheapest kind of tool and the Compass costs the most, in both profiles', () => {
    for (const profile of profiles) {
      const c = config.economy[profile].cost;
      expect(c.spotlight).toBe(Math.min(...Object.values(c)));
      expect(c.compass).toBe(Math.max(...Object.values(c)));
    }
  });

  it('cell candidates are the symbols missing from row, column and box', () => {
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

  it('ranks boxes by moves, then by how full they are, then map order', () => {
    // Box 35 gets three lone gaps, box 0 two, box 14 and box 7 one each. Every gap is
    // alone in its row and column, so each is a naked single.
    const gaps = [cellAt(30, 30), cellAt(31, 31), cellAt(32, 32), cellAt(0, 0), cellAt(1, 1), cellAt(14, 14), cellAt(6, 6)];
    const g = gameWithGaps(gaps);
    expect(g.rankedBoxes()).toEqual([
      { box: 35, moves: 3 },
      { box: 0, moves: 2 },
      { box: 7, moves: 1 },
      { box: 14, moves: 1 },
    ]);
    expect(g.movesIn(35)).toBe(3);
    expect(g.movesIn(20)).toBe(0);
    expect(g.bestBoxes(2)).toEqual(new Set([35, 0]));
  });

  it('a fuller box wins a tie on moves', () => {
    // Box 5 has three gaps and box 2 one. Stub the singles so each holds exactly one move.
    const g = gameWithGaps([cellAt(0, 30), cellAt(1, 31), cellAt(2, 32), cellAt(0, 12)]);
    g.singles = () => [
      { cell: cellAt(0, 30), symbol: g.solution[cellAt(0, 30)], kind: 'naked' },
      { cell: cellAt(0, 12), symbol: g.solution[cellAt(0, 12)], kind: 'naked' },
    ];
    expect(g.rankedBoxes()).toEqual([
      { box: 2, moves: 1 },
      { box: 5, moves: 1 },
    ]);
  });

  it('the ranking on a real board is ordered by moves, fullness, then map order', () => {
    const g = fresh();
    const ranked = g.rankedBoxes();
    for (let k = 1; k < ranked.length; k++) {
      const a = ranked[k - 1];
      const b = ranked[k];
      const order = a.moves - b.moves || g.boxFilled(a.box) - g.boxFilled(b.box) || b.box - a.box;
      expect(order).toBeGreaterThan(0);
    }
  });

  it('move counts match the singles in each box', () => {
    const g = fresh();
    const counts = new Map<number, number>();
    for (const s of g.singles()) counts.set(boxOf(s.cell), (counts.get(boxOf(s.cell)) ?? 0) + 1);
    const ranked = g.rankedBoxes();
    expect(ranked.length).toBe(g.readyBoxes().size);
    for (const r of ranked) expect(r.moves).toBe(counts.get(r.box));
  });

  it('the map marks only the best few boxes, even on a fresh board', () => {
    const g = fresh();
    expect(g.readyBoxes().size).toBeGreaterThan(config.map.bestBoxes);
    const best = g.bestBoxes();
    expect(best.size).toBe(config.map.bestBoxes);
    const ranked = g.rankedBoxes();
    const cutoff = ranked[config.map.bestBoxes - 1].moves;
    for (const b of best) expect(g.movesIn(b)).toBeGreaterThanOrEqual(cutoff);
    for (const r of ranked) if (!best.has(r.box)) expect(r.moves).toBeLessThanOrEqual(cutoff);
  });

  it('the compass finds moves the map does not mark', () => {
    // Boxes 33, 34 and 35 hold three moves each and take the map marks.
    // From box 0 the compass still points at box 0 itself.
    const gaps = [0, 1, 2].flatMap((k) => [cellAt(30 + k, 18 + k), cellAt(33 + k, 24 + k), cellAt(30 + k, 33 - k)]);
    // Box 0 and box 31 hold one move each.
    gaps.push(cellAt(2, 3), cellAt(34, 7));
    const g = gameWithGaps(gaps);
    expect(g.bestBoxes()).toEqual(new Set([33, 34, 35]));
    expect(g.compass(0)).toBe(0);
    expect(g.compass(1)).toBe(0);
    // From box 32, boxes 31 and 33 are both one step away: more moves wins.
    expect(g.movesIn(31)).toBe(1);
    expect(g.compass(32)).toBe(33);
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

  it('loads a save written before the tool changes, keeping its charges', () => {
    // A version 1 save exactly as older builds wrote it, mid-game with no charges left.
    const g = fresh();
    const [a] = emptyCells(g);
    g.place(a, g.solution[a]);
    const old = {
      v: 1, seed: g.seed, share: g.share, givens: g.toSave().givens, solution: g.toSave().solution,
      board: g.toSave().board, charges: 0, points: 2, streak: 1, bestStreak: 1, placements: 1, mistakes: 0,
    };
    const h = Game.fromSave(JSON.parse(JSON.stringify(old)));
    expect(h.charges).toBe(0);
    expect(h.points).toBe(2);
    expect(h.board[a]).toBe(g.solution[a]);
    expect(h.boxMissing(boxOf(a))).toEqual(g.boxMissing(boxOf(a)));
    expect(Object.keys(h.toSave()).sort()).toEqual(Object.keys(old).sort());
    // The profile comes from the settings, never from the save.
    expect(h.profile).toBe('normal');
    const c = Game.fromSave(JSON.parse(JSON.stringify(old)), 'cheater');
    expect(c.profile).toBe('cheater');
    expect(c.charges).toBe(0);
    expect(c.toSave()).toEqual(old);
  });

  it('stores the board compactly (one character per cell)', () => {
    const d = fresh().toSave();
    expect(d.board).toHaveLength(CELLS);
    expect(d.givens).toHaveLength(CELLS);
  });
});
