import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  generate, lineOrder, patternGrid, permuteCols, permuteRows, relabel, shuffledSolution, transpose,
} from '../src/core/generator';
import { BOX, CELLS, N, isComplete, isConsistent } from '../src/core/grid';
import { mulberry32, range, shuffle } from '../src/core/rng';
import { SinglesSolver, singlesSolve } from '../src/core/solver';
import { countSolutions } from './helpers/backtrack';
import { playBoxMoves } from './helpers/boxPlay';

const SEEDS = range(50);
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);

describe('pattern grid', () => {
  it('cell(r,c) = (6(r mod 6) + floor(r/6) + c) mod 36 is a valid solution', () => {
    const g = patternGrid();
    expect(g[0]).toBe(0);
    expect(g[1 * N + 0]).toBe(6); // r=1: 6*1 + 0 + 0
    expect(g[6 * N + 0]).toBe(1); // r=6: 0 + 1 + 0
    expect(g[35 * N + 35]).toBe((6 * 5 + 5 + 35) % 36);
    expect(isComplete(g)).toBe(true);
  });
});

describe('shuffle operations keep a grid valid', () => {
  const base = patternGrid();

  it('line orders permute lines within bands and permute the bands', () => {
    for (const seed of SEEDS) {
      const order = lineOrder(mulberry32(seed));
      expect([...order].sort((a, b) => a - b)).toEqual(range(N));
      for (let band = 0; band < BOX; band++) {
        const lines = order.slice(band * BOX, band * BOX + BOX);
        const src = Math.floor(lines[0] / BOX);
        expect(lines.every((l) => Math.floor(l / BOX) === src)).toBe(true);
      }
    }
  });

  it('relabelling symbols', () => {
    for (const seed of SEEDS) expect(isComplete(relabel(base, shuffle(range(N), mulberry32(seed))))).toBe(true);
  });

  it('permuting rows within bands only', () => {
    for (const seed of SEEDS) {
      const rng = mulberry32(seed);
      const order: number[] = [];
      for (let b = 0; b < BOX; b++) for (const k of shuffle(range(BOX), rng)) order.push(b * BOX + k);
      expect(isComplete(permuteRows(base, order))).toBe(true);
    }
  });

  it('permuting bands only', () => {
    for (const seed of SEEDS) {
      const bands = shuffle(range(BOX), mulberry32(seed));
      const order = bands.flatMap((b) => range(BOX).map((k) => b * BOX + k));
      expect(isComplete(permuteRows(base, order))).toBe(true);
    }
  });

  it('permuting columns within stacks and permuting stacks', () => {
    for (const seed of SEEDS) expect(isComplete(permuteCols(base, lineOrder(mulberry32(seed))))).toBe(true);
  });

  it('transposing', () => {
    expect(isComplete(transpose(base))).toBe(true);
    expect(same(transpose(transpose(base)), base)).toBe(true);
  });

  it('a permutation that splits a band breaks the grid (the checker would notice)', () => {
    const order = range(N);
    [order[5], order[6]] = [order[6], order[5]]; // swap rows across a band boundary
    expect(isComplete(permuteRows(base, order))).toBe(false);
  });

  it('the full shuffle gives a valid grid for many seeds, and different grids for different seeds', () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const g = shuffledSolution(mulberry32(seed));
      expect(isComplete(g)).toBe(true);
      seen.add(Array.from(g.slice(0, 100)).join(','));
    }
    expect(seen.size).toBe(SEEDS.length);
  });
});

describe('generate', () => {
  // Generate each puzzle once and share it across the checks below.
  const hard = ['alpha', 'beta', 'gamma'].map((seed) => generate(seed, { targetGivenShare: 0 }));

  it('gives the same puzzle for the same seed', () => {
    const again = generate('alpha', { targetGivenShare: 0 });
    expect(same(again.givens, hard[0].givens)).toBe(true);
    expect(same(again.solution, hard[0].solution)).toBe(true);
  });

  it('gives different puzzles for different seeds', () => {
    expect(same(hard[0].solution, hard[1].solution)).toBe(false);
    expect(same(hard[0].givens, hard[1].givens)).toBe(false);
  });

  it('has a valid solution and givens that are a consistent subset of it', () => {
    for (const p of hard) {
      expect(isComplete(p.solution)).toBe(true);
      expect(isConsistent(p.givens)).toBe(true);
      let count = 0;
      for (let i = 0; i < CELLS; i++) {
        if (p.givens[i] < 0) continue;
        count++;
        if (p.givens[i] !== p.solution[i]) throw new Error(`given ${i} differs from the solution`);
      }
      expect(count).toBe(p.givenCount);
    }
  });

  it('is singles-solvable to the expected solution', () => {
    for (const p of hard) {
      const s = singlesSolve(p.givens);
      expect(s.result).toBe('solved');
      expect(same(s.board, p.solution)).toBe(true);
    }
  });

  it('has exactly one solution, by an independent backtracking count', () => {
    for (const p of hard.slice(0, 2)) expect(countSolutions(p.givens, 2, 5000)).toBe(1);
  });

  it('lands near 47% givens at the hardest setting', () => {
    for (const p of hard) {
      const share = p.givenCount / CELLS;
      expect(share).toBeGreaterThan(0.4);
      expect(share).toBeLessThan(0.52);
    }
  });

  it('stops at the target share of givens', () => {
    const p = generate('target', { targetGivenShare: 0.7 });
    expect(p.givenCount).toBe(Math.ceil(0.7 * CELLS));
    expect(singlesSolve(p.givens).result).toBe('solved');
  });

  it('is minimal for hidden singles: removing any remaining given breaks a hidden-singles solve', () => {
    const p = hard[2];
    const solver = new SinglesSolver().setMoves('hidden');
    const board = Int8Array.from(p.givens);
    for (const i of range(CELLS).filter((j) => board[j] >= 0).slice(0, 60)) {
      const v = board[i];
      board[i] = -1;
      expect(solver.load(board).solve()).not.toBe('solved');
      board[i] = v;
    }
  });

  it('offers at least one single at every step, and each is right', () => {
    const p = hard[1];
    const solver = new SinglesSolver();
    const board = Int8Array.from(p.givens);
    let empty = CELLS - p.givenCount;
    while (empty > 0) {
      const singles = solver.load(board).findSingles();
      if (singles.length === 0) throw new Error(`no single with ${empty} cells left`);
      for (const s of singles) if (s.symbol !== p.solution[s.cell]) throw new Error('wrong single');
      // Apply one, as a player would.
      board[singles[0].cell] = singles[0].symbol;
      empty--;
    }
    expect(same(board, p.solution)).toBe(true);
  });

  it('every default puzzle solves with hidden singles alone, never needing a naked single', () => {
    const hiddenOnly = new SinglesSolver().setMoves('hidden');
    const puzzles = [...hard, generate('std', { targetGivenShare: 0.55 }), generate('gentle', { targetGivenShare: 0.65 })];
    for (const p of puzzles) {
      expect(hiddenOnly.load(p.givens).solve()).toBe('solved');
      expect(same(hiddenOnly.board, p.solution)).toBe(true);
    }
  });

  it("with moves: 'singles' it still gives the old generator's output byte for byte", () => {
    // Hashes of givens and solution from the generator before issue #50 made hidden singles the default.
    const pins: [string, number, number, string][] = [
      ['alpha', 0, 613, 'c9e05106fbc87cb889cb6a36fe8554936c939833431b4561926641fd59ebb207'],
      ['pin-standard', 0.55, 713, '0675d251ba9173e6e46a665d436e59fd8510d30608b7ce249246d9280d5adb2e'],
    ];
    for (const [seed, share, count, hash] of pins) {
      const p = generate(seed, { targetGivenShare: share, moves: 'singles' });
      expect(p.givenCount).toBe(count);
      expect(createHash('sha256').update(p.givens).update(p.solution).digest('hex')).toBe(hash);
    }
  });

  it('reports progress', () => {
    const calls: number[] = [];
    generate('progress', { targetGivenShare: 0.8, onProgress: (done) => calls.push(done) });
    expect(calls.at(-1)).toBe(CELLS);
  });
});

describe('generate with box moves only', () => {
  const levels = [0.65, 0.55, 0];
  const puzzles = levels.flatMap((share) =>
    ['box-a', 'box-b'].map((seed) => ({ share, p: generate(seed, { targetGivenShare: share, moves: 'box' }) })),
  );

  it('every puzzle is solvable with box moves alone, by an independent player', () => {
    for (const { p } of puzzles) {
      const played = playBoxMoves(p.givens);
      expect(played.left).toBe(0);
      expect(same(played.board, p.solution)).toBe(true);
      expect(played.moves).toBe(CELLS - p.givenCount);
    }
  });

  it('every puzzle is solvable by the solver in box-only mode', () => {
    const solver = new SinglesSolver().setMoves('box');
    for (const { p } of puzzles) {
      expect(solver.load(p.givens).solve()).toBe('solved');
      expect(same(solver.board, p.solution)).toBe(true);
    }
  });

  it('has exactly one solution, by an independent backtracking count', () => {
    expect(countSolutions(puzzles.at(-1)!.p.givens, 2, 5000)).toBe(1);
  });

  it('reaches the Gentle and Standard targets, and goes about as low as the default at the hardest', () => {
    for (const { share, p } of puzzles) {
      if (share > 0) expect(p.givenCount).toBe(Math.ceil(share * CELLS));
      else expect(p.givenCount / CELLS).toBeLessThan(0.52);
    }
  });

  it('is minimal for box moves: removing a remaining given leaves box moves stuck', () => {
    const p = puzzles.at(-1)!.p;
    const board = Int8Array.from(p.givens);
    for (const i of range(CELLS).filter((j) => board[j] >= 0).slice(0, 40)) {
      const v = board[i];
      board[i] = -1;
      expect(playBoxMoves(board).left).toBeGreaterThan(0);
      board[i] = v;
    }
  });

  it('gives the same puzzle for the same seed, and a different one from the default', () => {
    const again = generate('box-a', { targetGivenShare: 0, moves: 'box' });
    expect(same(again.givens, puzzles[4].p.givens)).toBe(true);
    const plain = generate('box-a', { targetGivenShare: 0 });
    expect(same(plain.solution, again.solution)).toBe(true);
    expect(same(plain.givens, again.givens)).toBe(false);
  });

  it('default puzzles below Gentle need more than box moves (why the option exists)', () => {
    const p = generate('pin-standard', { targetGivenShare: 0.55 });
    expect(playBoxMoves(p.givens).left).toBeGreaterThan(0);
    expect(new SinglesSolver().setMoves('box').load(p.givens).solve()).toBe('stuck');
  });
});
