// Words for the box header's sure-move line. Pure, so they can be tested without a DOM.
// A sure move is one a naked or hidden single finds.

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
