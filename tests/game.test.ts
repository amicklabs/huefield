import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { generate } from '../src/core/generator';
import { CELLS, boxOf } from '../src/core/grid';
import { Game } from '../src/game/state';

const puzzle = generate('game-tests', { targetGivenShare: 0.6 });
const fresh = () => Game.fromPuzzle(puzzle, 0.6);
const emptyCells = (g: Game) => Array.from({ length: CELLS }, (_, i) => i).filter((i) => g.board[i] < 0);

describe('Game', () => {
  it('bounces a wrong placement and resets only the streak', () => {
    const g = fresh();
    const [a, b] = emptyCells(g);
    expect(g.place(a, g.solution[a]).ok).toBe(true);
    const charges = g.charges;
    const points = g.points;
    const r = g.place(b, (g.solution[b] + 1) % 36);
    expect(r).toEqual({ ok: false, reason: 'wrong' });
    expect(g.board[b]).toBe(-1);
    expect(g.streak).toBe(0);
    expect(g.charges).toBe(charges);
    expect(g.points).toBe(points);
  });

  it('earns a charge every few correct placements', () => {
    const g = fresh();
    const start = g.charges;
    const cells = emptyCells(g).slice(0, config.meter.pointsPerCharge);
    for (const c of cells) g.place(c, g.solution[c]);
    expect(g.charges).toBe(start + 1);
  });

  it('streaks earn charges faster', () => {
    const steady = fresh();
    const streaky = fresh();
    steady.charges = 0;
    streaky.charges = 0;
    const cells = emptyCells(steady).slice(0, 15);
    for (const c of cells) {
      // Break the streak every time for one game.
      steady.place(c, (steady.solution[c] + 1) % 36);
      steady.place(c, steady.solution[c]);
      streaky.place(c, streaky.solution[c]);
    }
    const total = (g: Game) => g.charges * config.meter.pointsPerCharge + g.points;
    expect(total(streaky)).toBeGreaterThan(total(steady));
  });

  it('spends charges on tools', () => {
    const g = fresh();
    g.charges = 2;
    expect(g.spend('compass')).toBe(false);
    expect(g.spend('spotlight')).toBe(true);
    expect(g.charges).toBe(0);
  });

  it('reports ready boxes and a compass target that holds a single', () => {
    const g = fresh();
    const ready = g.readyBoxes();
    expect(ready.size).toBeGreaterThan(0);
    const b = g.compass(0);
    expect(ready.has(b)).toBe(true);
    for (const s of g.singles()) expect(s.symbol).toBe(g.solution[s.cell]);
    expect(g.singles().some((s) => boxOf(s.cell) === b)).toBe(true);
  });

  it('reports completions and solves to the end', () => {
    const g = fresh();
    let boxes = 0;
    let last;
    for (const c of emptyCells(g)) {
      last = g.place(c, g.solution[c]);
      if (last.ok) boxes += last.completions.filter((x) => x.kind === 'box').length;
    }
    expect(boxes).toBeLessThanOrEqual(36);
    expect(last && last.ok && last.solved).toBe(true);
  });

  it('round-trips through a save', () => {
    const g = fresh();
    const c = emptyCells(g)[0];
    g.place(c, g.solution[c]);
    const h = Game.fromSave(JSON.parse(JSON.stringify(g.toSave())));
    expect(Array.from(h.board)).toEqual(Array.from(g.board));
    expect(h.isGiven[c]).toBe(0);
    expect(h.charges).toBe(g.charges);
  });
});
