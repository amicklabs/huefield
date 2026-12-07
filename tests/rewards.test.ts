import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { generate, patternGrid } from '../src/core/generator';
import { CELLS, cellAt } from '../src/core/grid';
import { range } from '../src/core/rng';
import { Game, rewardPoints, type Reward } from '../src/game/state';

const r = config.rewards;
const minP = r.segment.minPlayerCells;

/**
 * A game on the pattern grid with the listed cells empty, plus one far-away gap in every
 * row and column they touch, so no full row or column completes while the test plays them.
 */
function gameWithGaps(cells: number[], blockLines = true): Game {
  const solution = patternGrid();
  const givens = Int8Array.from(solution);
  for (const c of cells) givens[c] = -1;
  if (blockLines) {
    for (const c of cells) {
      const row = Math.floor(c / 36);
      const col = c % 36;
      givens[cellAt(row, 30 + (row % 6))] = -1; // box in the last stack
      givens[cellAt(30 + (col % 6), col)] = -1; // box in the last band
    }
  }
  return new Game('custom', 1, givens, solution);
}

/** Plays the cells in order and returns the rewards of the last placement. */
function play(g: Game, cells: number[]): Reward[] {
  let last: Reward[] = [];
  for (const c of cells) {
    const res = g.place(c, g.solution[c]);
    if (!res.ok) throw new Error('placement refused');
    last = res.rewards;
  }
  return last;
}

const ofKind = <K extends Reward['kind']>(rs: Reward[], kind: K) =>
  rs.filter((x): x is Extract<Reward, { kind: K }> => x.kind === kind);

describe('segment rewards', () => {
  it('fire when a row segment inside a box fills and the player filled enough of it', () => {
    const cells = range(minP).map((c) => cellAt(0, c));
    const g = gameWithGaps([...cells, cellAt(3, 3)]);
    expect(ofKind(play(g, cells), 'segment')).toEqual([{ kind: 'segment', box: 0, line: 'row', index: 0 }]);
  });

  it('fire for a column segment too, and for both at once', () => {
    // Row 0 and column k of box 0 share the corner cell (0, k), played last.
    const k = minP - 1;
    const row = range(k).map((c) => cellAt(0, c));
    const col = range(k).map((i) => cellAt(i + 1, k));
    const corner = cellAt(0, k);
    const g = gameWithGaps([...row, ...col, corner, cellAt(5, 5)]);
    const rs = ofKind(play(g, [...row, ...col, corner]), 'segment');
    expect(rs).toContainEqual({ kind: 'segment', box: 0, line: 'row', index: 0 });
    expect(rs).toContainEqual({ kind: 'segment', box: 0, line: 'column', index: k });
    expect(rs).toHaveLength(2);
  });

  it('do not fire for a segment that was mostly given', () => {
    const cells = range(minP - 1).map((c) => cellAt(0, c));
    const g = gameWithGaps([...cells, cellAt(3, 3)]);
    expect(ofKind(play(g, cells), 'segment')).toEqual([]);
  });

  it('do not fire while the segment still has a gap', () => {
    const cells = range(minP + 1).map((c) => cellAt(0, c));
    const g = gameWithGaps([...cells, cellAt(3, 3)]);
    expect(ofKind(play(g, cells.slice(0, minP)), 'segment')).toEqual([]);
  });

  it('give way to the celebration when the same placement finishes the full row', () => {
    const cells = range(6).map((c) => cellAt(0, c));
    const g = gameWithGaps([...cells, cellAt(3, 3)], false);
    const last = g.place(cells[0], g.solution[cells[0]]);
    expect(last.ok && last.rewards).toEqual([]);
    play(g, cells.slice(1, 5));
    const res = g.place(cells[5], g.solution[cells[5]]);
    expect(res.ok && res.completions).toContainEqual({ kind: 'row', index: 0 });
    expect(res.ok && ofKind(res.rewards, 'segment')).toEqual([]);
  });
});

describe('box milestones', () => {
  // Box 0 with 8 empty cells, rows 0 and 1, columns 0 to 3.
  const cells = [0, 1].flatMap((row) => range(4).map((c) => cellAt(row, c)));

  it('fire once at each configured share of the box\'s empty cells', () => {
    const g = gameWithGaps(cells);
    const fired: { at: number; share: number }[] = [];
    cells.forEach((c, k) => {
      const res = g.place(c, g.solution[c]);
      if (res.ok) for (const m of ofKind(res.rewards, 'boxMilestone')) fired.push({ at: k + 1, share: m.share });
    });
    const expected = r.boxMilestones
      .map((share) => ({ at: Math.ceil(share * cells.length), share }))
      .filter((x) => x.at < cells.length);
    expect(fired).toEqual(expected);
  });

  it('count only the cells the player has to fill, not the givens', () => {
    const g = gameWithGaps(cells);
    expect(g.boxGivens(0)).toBe(36 - cells.length);
    const half = Math.ceil(0.5 * cells.length);
    // The box is already 28/36 full, far past 50% of all cells, yet halfway comes at 4 played.
    const rs = play(g, cells.slice(0, half));
    if (r.boxMilestones.includes(0.5)) expect(ofKind(rs, 'boxMilestone')).toEqual([{ kind: 'boxMilestone', box: 0, share: 0.5 }]);
  });

  it('give way to the box celebration on the placement that finishes the box', () => {
    // Two empty cells: 75% of 2 rounds up to 2, the finishing placement.
    const two = [cellAt(0, 0), cellAt(1, 1)];
    const g = gameWithGaps(two);
    const res = g.place(two[0], g.solution[two[0]]);
    const res2 = g.place(two[1], g.solution[two[1]]);
    expect(res2.ok && res2.completions).toContainEqual({ kind: 'box', index: 0 });
    expect(res2.ok && ofKind(res2.rewards, 'boxMilestone')).toEqual([]);
    expect(res.ok && ofKind(res.rewards, 'boxMilestone')).toEqual(
      r.boxMilestones.includes(0.5) ? [{ kind: 'boxMilestone', box: 0, share: 0.5 }] : [],
    );
  });
});

describe('placement milestones', () => {
  const puzzle = generate('reward-tests', { targetGivenShare: 0.6 });

  it('fire at the early counts and then every placementsEvery', () => {
    const g = Game.fromPuzzle(puzzle, 0.6);
    const empties = range(CELLS).filter((i) => g.board[i] < 0).slice(0, 120);
    const fired: number[] = [];
    for (const c of empties) {
      const res = g.place(c, g.solution[c]);
      if (res.ok) for (const m of ofKind(res.rewards, 'placements')) fired.push(m.count);
    }
    const expected = range(120)
      .map((k) => k + 1)
      .filter((n) => (r.placementsAt as readonly number[]).includes(n) || (r.placementsEvery > 0 && n % r.placementsEvery === 0));
    expect(fired).toEqual(expected);
    expect(fired[0]).toBeLessThanOrEqual(5);
  });

  it('do not count wrong placements', () => {
    const g = Game.fromPuzzle(puzzle, 0.6);
    const [first, ...rest] = range(CELLS).filter((i) => g.board[i] < 0);
    for (let k = 0; k < 10; k++) g.place(first, (g.solution[first] + 1) % 36);
    const fired: number[] = [];
    for (const c of rest.slice(0, 5)) {
      const res = g.place(c, g.solution[c]);
      if (res.ok) for (const m of ofKind(res.rewards, 'placements')) fired.push(m.count);
    }
    expect(fired).toEqual((r.placementsAt as readonly number[]).filter((n) => n <= 5));
  });

  it('carry on from the saved count after a reload', () => {
    const g = Game.fromPuzzle(puzzle, 0.6);
    const empties = range(CELLS).filter((i) => g.board[i] < 0);
    play(g, empties.slice(0, r.placementsEvery - 1));
    const h = Game.fromSave(JSON.parse(JSON.stringify(g.toSave())));
    const c = empties[r.placementsEvery - 1];
    const res = h.place(c, h.solution[c]);
    expect(res.ok && ofKind(res.rewards, 'placements')).toEqual([{ kind: 'placements', count: r.placementsEvery }]);
  });
});

describe('reward bonus points', () => {
  it('add the configured bonus to the meter', () => {
    expect(
      rewardPoints([
        { kind: 'segment', box: 0, line: 'row', index: 0 },
        { kind: 'boxMilestone', box: 0, share: 0.5 },
        { kind: 'placements', count: 5 },
      ]),
    ).toBeCloseTo(r.segment.bonusPoints + r.boxMilestoneBonusPoints + r.placementsBonusPoints, 10);
  });

  it('are paid on the placement that earns the reward', () => {
    const cells = range(minP).map((c) => cellAt(0, c));
    const g = gameWithGaps([...cells, cellAt(3, 3)]);
    g.charges = 0;
    play(g, cells.slice(0, -1));
    const total = () => g.charges * config.meter.pointsPerCharge + g.points;
    g.streak = 0;
    const before = total();
    const last = cells[cells.length - 1];
    const res = g.place(last, g.solution[last]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // With the streak reset the placement itself earns exactly 1 point.
    expect(total() - before).toBeCloseTo(1 + rewardPoints(res.rewards), 10);
    expect(rewardPoints(res.rewards)).toBeGreaterThanOrEqual(r.segment.bonusPoints);
  });
});
