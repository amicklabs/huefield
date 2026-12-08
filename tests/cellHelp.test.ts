import { describe, expect, it } from 'vitest';
import { generate, patternGrid } from '../src/core/generator';
import { BOX, CELLS, N, boxOf, cellAt, cellUnits, unitCells } from '../src/core/grid';
import { range } from '../src/core/rng';
import { Game } from '../src/game/state';
import { boxStatusText, cellHelpText, cellShortText } from '../src/ui/cellHelp';

const puzzle = generate('cell-help-tests', { targetGivenShare: 0.55 });
const fresh = () => Game.fromPuzzle(puzzle, 0.55);
const emptyCells = (g: Game) => range(CELLS).filter((i) => g.board[i] < 0);
const boxCells = (b: number) => range(N).map((k) => unitCells[(2 * N + b) * N + k]);

/** A game on the pattern grid with only the listed cells empty. */
function gameWithGaps(cells: number[]): Game {
  const solution = patternGrid();
  const givens = Int8Array.from(solution);
  for (const c of cells) givens[c] = -1;
  return new Game('custom', 1, givens, solution);
}

/** A fresh game with `n` real singles played, so the board is part way through. */
function played(n: number): Game {
  const g = fresh();
  for (let k = 0; k < n; k++) {
    const s = g.singles()[0];
    if (!s) break;
    g.place(s.cell, s.symbol);
  }
  return g;
}

describe('what the selected cell could be', () => {
  it('is nothing for a filled cell', () => {
    const g = fresh();
    const given = range(CELLS).find((i) => g.isGiven[i])!;
    expect(g.cellHelp(given)).toBeNull();
  });

  it('lists exactly the symbols its board row and board column need that the box lacks', () => {
    const g = fresh();
    for (const i of emptyCells(g).slice(0, 80)) {
      const help = g.cellHelp(i)!;
      const used = new Set<number>();
      for (let k = 0; k < 3; k++) for (const j of range(N).map((x) => unitCells[cellUnits[i * 3 + k] * N + x])) if (g.board[j] >= 0) used.add(g.board[j]);
      expect(help.candidates).toEqual(range(N).filter((s) => !used.has(s)));
      expect(help.candidates).toContain(g.solution[i]);
      expect(new Set(help.candidates)).toEqual(g.candidates(i));
    }
  });

  it('a cell whose only fit is one symbol is a naked single', () => {
    // Box 0 empty on the pattern grid: each cell's row and column share one missing symbol.
    const g = gameWithGaps(boxCells(0));
    for (const i of boxCells(0)) expect(g.cellHelp(i)).toEqual({ kind: 'naked', candidates: [g.solution[i]] });
  });

  it('calls a cell sure exactly when a naked or hidden single fills it', () => {
    for (const g of [fresh(), played(150)]) {
      const sure = new Set(g.singles().map((s) => s.cell));
      let open = 0;
      for (const i of emptyCells(g)) {
        const help = g.cellHelp(i)!;
        expect(help.kind !== 'open').toBe(sure.has(i));
        if (help.kind === 'open') open++;
        if (help.kind !== 'naked') expect(help.candidates.length).toBeGreaterThan(1);
      }
      // A real board has plenty of cells that aren't solvable yet.
      expect(open).toBeGreaterThan(0);
    }
  });

  it('names a unit where one of the cell\'s possibilities has no other place', () => {
    const g = played(60);
    let seen = 0;
    for (const i of emptyCells(g)) {
      const help = g.cellHelp(i)!;
      if (help.kind !== 'hidden') continue;
      seen++;
      const u = cellUnits[i * 3 + { row: 0, column: 1, box: 2 }[help.unit]];
      const others = range(N).map((k) => unitCells[u * N + k]).filter((j) => j !== i && g.board[j] < 0);
      const onlyHere = help.candidates.filter((s) => others.every((j) => !g.candidates(j).has(s)));
      expect(onlyHere.length).toBeGreaterThan(0);
      // The answer is among them: a hidden single never points at a wrong symbol.
      expect(onlyHere).toContain(g.solution[i]);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('sure moves per box', () => {
  it('counts the cells in each box that the cell help calls sure', () => {
    const g = played(100);
    for (let b = 0; b < N; b++) {
      const sure = boxCells(b).filter((i) => {
        const h = g.cellHelp(i);
        return h !== null && h.kind !== 'open';
      }).length;
      expect(g.movesIn(b)).toBe(sure);
    }
  });

  it('counts lone gaps as one sure move each', () => {
    const g = gameWithGaps([cellAt(30, 30), cellAt(31, 31), cellAt(0, 0)]);
    expect(g.movesIn(35)).toBe(2);
    expect(g.movesIn(0)).toBe(1);
    expect(g.movesIn(14)).toBe(0);
  });
});

describe('pointer to a box with a sure move', () => {
  it('is -1 when the box has its own sure move', () => {
    const g = gameWithGaps([cellAt(0, 0), cellAt(30, 30)]);
    expect(g.pointerBox(0)).toBe(-1);
    expect(g.pointerBox(35)).toBe(-1);
  });

  it('points to the nearest box with a sure move', () => {
    const g = gameWithGaps([cellAt(0, 0), cellAt(30, 30)]);
    expect(g.pointerBox(1)).toBe(0);
    expect(g.pointerBox(34)).toBe(35);
    expect(g.pointerBox(29)).toBe(35);
  });

  it('only points to boxes the map marks, ties going to the better ranked', () => {
    // Boxes 33, 34 and 35 have three moves each and take the map's marks; box 31 has one.
    const gaps = [0, 1, 2].flatMap((k) => [cellAt(30 + k, 18 + k), cellAt(33 + k, 24 + k), cellAt(30 + k, 33 - k)]);
    gaps.push(cellAt(34, 7));
    const g = gameWithGaps(gaps);
    expect(g.bestBoxes()).toEqual(new Set([33, 34, 35]));
    // The Compass would point at box 31 from box 30; the header names a marked box.
    expect(g.compass(30)).toBe(31);
    expect(g.pointerBox(30)).toBe(33);
    expect(g.pointerBox(0)).toBe(33);
  });

  it('on a real board, the pointer is a marked box at least as near as any other marked box', () => {
    const g = fresh();
    const best = g.bestBoxes();
    const dist = (a: number, b: number) => Math.abs(((a / BOX) | 0) - ((b / BOX) | 0)) + Math.abs((a % BOX) - (b % BOX));
    for (let from = 0; from < N; from++) {
      const p = g.pointerBox(from);
      if (g.movesIn(from)) {
        expect(p).toBe(-1);
        continue;
      }
      expect(best.has(p)).toBe(true);
      for (const b of best) expect(dist(from, p)).toBeLessThanOrEqual(dist(from, b));
    }
  });

  it('is -1 when no box has a sure move', () => {
    const g = gameWithGaps([]);
    expect(g.pointerBox(boxOf(0))).toBe(-1);
  });
});

describe('cell help words', () => {
  it('the box line counts sure moves or names a box to try', () => {
    expect(boxStatusText(3, 10, null)).toBe('3 sure moves in this box');
    expect(boxStatusText(1, 10, null)).toBe('1 sure move in this box');
    expect(boxStatusText(0, 10, 'Box 14')).toBe('No sure moves here yet. Try Box 14.');
    expect(boxStatusText(0, 10, null)).toBe('No sure moves here yet.');
    expect(boxStatusText(0, 0, 'Box 14')).toBe('');
  });

  it('says when a cell is not solvable yet and where to go instead', () => {
    const open = { kind: 'open' as const, candidates: [1, 2, 3, 4] };
    expect(cellHelpText(open, 2, null)).toBe("4 possibilities, so this cell isn't solvable yet. This box has 2 sure moves: try another empty cell.");
    expect(cellHelpText(open, 0, 'Box 7')).toBe("4 possibilities, so this cell isn't solvable yet. Nothing is sure in this box yet. Try Box 7.");
    expect(cellHelpText(open, 0, null)).toBe("4 possibilities, so this cell isn't solvable yet.");
    expect(cellShortText(open)).toBe('not solvable yet');
  });

  it('hints at a hidden single without naming the symbol', () => {
    const hidden = { kind: 'hidden' as const, candidates: [1, 2, 3], unit: 'row' as const };
    expect(cellHelpText(hidden, 1, null)).toBe('3 could fit, and one of them has no other place in its board row.');
    expect(cellHelpText({ ...hidden, unit: 'box' }, 1, null)).toBe('3 could fit, and one of them has no other place in this box.');
    expect(cellShortText(hidden)).toBe('one is sure');
  });

  it('a naked single is sure', () => {
    const naked = { kind: 'naked' as const, candidates: [5] };
    expect(cellHelpText(naked, 1, null)).toBe('Only one symbol fits here.');
    expect(cellShortText(naked)).toBe('sure');
  });
});
