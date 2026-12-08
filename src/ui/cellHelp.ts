// Words for the selected cell's help and the box header's sure-move line.
// Pure, so they can be tested without a DOM. A sure move is one a naked or hidden single finds.

import type { CellHelp } from '../game/state';

const moves = (n: number) => `${n} sure move${n === 1 ? '' : 's'}`;

/**
 * The line under the box name: how many sure moves the box has, without saying where.
 * With none, it names a box that has one (`pointer`, a label such as "Box 14"), if any.
 * Empty for a finished box.
 */
export function boxStatusText(sureMoves: number, empty: number, pointer: string | null): string {
  if (empty === 0) return '';
  if (sureMoves > 0) return `${moves(sureMoves)} in this box`;
  return pointer ? `No sure moves here yet. Try ${pointer}.` : 'No sure moves here yet.';
}

const UNIT_WORDS = { box: 'this box', row: 'its board row', column: 'its board column' } as const;

/**
 * What the selected cell's help says under "This cell could be". `boxMoves` is the box's
 * sure-move count and `pointer` the box to try when it has none.
 */
export function cellHelpText(help: CellHelp, boxMoves: number, pointer: string | null): string {
  const n = help.candidates.length;
  if (help.kind === 'naked') return 'Only one symbol fits here.';
  if (help.kind === 'hidden') return `${n} could fit, and one of them has no other place in ${UNIT_WORDS[help.unit]}.`;
  const stuck = `${n} possibilities, so this cell isn't solvable yet.`;
  if (boxMoves > 0) return `${stuck} This box has ${moves(boxMoves)}: try another empty cell.`;
  return pointer ? `${stuck} Nothing is sure in this box yet. Try ${pointer}.` : stuck;
}

/** A few words for the line above the picker, after the cell's possibilities. */
export function cellShortText(help: CellHelp): string {
  if (help.kind === 'naked') return 'sure';
  if (help.kind === 'hidden') return 'one is sure';
  return 'not solvable yet';
}
