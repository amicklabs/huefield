// An independent box-only player for cross-checking box-only puzzles. It shares no code
// with the singles solver: it plays the one move the game is built around, a symbol with
// only one possible cell in its box, until no such move is left.

const B = 6;
const N = 36;

/** Play box moves until none is left. Returns the board and how many cells are still empty. */
export function playBoxMoves(givens: ArrayLike<number>): { board: number[]; left: number; moves: number } {
  const board = Array.from(givens);
  const rowHas = Array.from({ length: N }, () => new Set<number>());
  const colHas = Array.from({ length: N }, () => new Set<number>());
  const boxHas = Array.from({ length: N }, () => new Set<number>());
  const boxOf = (r: number, c: number) => Math.floor(r / B) * B + Math.floor(c / B);
  const put = (r: number, c: number, s: number) => {
    board[r * N + c] = s;
    rowHas[r].add(s);
    colHas[c].add(s);
    boxHas[boxOf(r, c)].add(s);
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (board[r * N + c] >= 0) put(r, c, board[r * N + c]);
  let moves = 0;
  for (let found = true; found; ) {
    found = false;
    for (let b = 0; b < N; b++) {
      const r0 = Math.floor(b / B) * B;
      const c0 = (b % B) * B;
      for (let s = 0; s < N; s++) {
        if (boxHas[b].has(s)) continue;
        const spots: [number, number][] = [];
        for (let r = r0; r < r0 + B; r++)
          for (let c = c0; c < c0 + B; c++)
            if (board[r * N + c] < 0 && !rowHas[r].has(s) && !colHas[c].has(s)) spots.push([r, c]);
        if (spots.length === 1) {
          put(spots[0][0], spots[0][1], s);
          moves++;
          found = true;
        }
      }
    }
  }
  return { board, left: board.filter((v) => v < 0).length, moves };
}
