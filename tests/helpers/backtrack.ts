// An independent solution counter for cross-checking uniqueness. It shares no code
// with the singles solver: plain boolean tables, and backtracking that branches on
// whichever cell or (unit, symbol) pair has the fewest options.

const B = 6;
const N = 36;

/**
 * Count solutions up to `limit`. Returns -1 if the search visits more than `maxNodes`
 * nodes, so a test can skip a puzzle that is too hard to settle quickly.
 */
export function countSolutions(board: ArrayLike<number>, limit = 2, maxNodes = 20000): number {
  const grid = Array.from(board);
  const rowHas = new Uint8Array(N * N);
  const colHas = new Uint8Array(N * N);
  const boxHas = new Uint8Array(N * N);
  const boxIdx = (r: number, c: number) => Math.floor(r / B) * B + Math.floor(c / B);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const v = grid[r * N + c];
      if (v < 0) continue;
      const b = boxIdx(r, c);
      if (rowHas[r * N + v] || colHas[c * N + v] || boxHas[b * N + v]) return 0;
      rowHas[r * N + v] = colHas[c * N + v] = boxHas[b * N + v] = 1;
    }
  const ok = (r: number, c: number, v: number) =>
    !rowHas[r * N + v] && !colHas[c * N + v] && !boxHas[boxIdx(r, c) * N + v];
  const set = (r: number, c: number, v: number, on: number) => {
    grid[r * N + c] = on ? v : -1;
    rowHas[r * N + v] = colHas[c * N + v] = boxHas[boxIdx(r, c) * N + v] = on;
  };
  // Cells of unit u: rows 0-35, columns 36-71, boxes 72-107.
  const unitCell = (u: number, k: number): [number, number] => {
    if (u < N) return [u, k];
    if (u < 2 * N) return [k, u - N];
    const b = u - 2 * N;
    return [Math.floor(b / B) * B + Math.floor(k / B), (b % B) * B + (k % B)];
  };
  const unitHas = (u: number, v: number) =>
    u < N ? rowHas[u * N + v] : u < 2 * N ? colHas[(u - N) * N + v] : boxHas[(u - 2 * N) * N + v];

  let found = 0;
  let nodes = 0;
  const search = (): void => {
    if (++nodes > maxNodes) return;
    // Pick the most constrained choice: a cell with fewest symbols, or a unit's symbol with fewest cells.
    let best: [number, number, number][] | null = null;
    for (let r = 0; r < N && (!best || best.length > 1); r++)
      for (let c = 0; c < N; c++) {
        if (grid[r * N + c] >= 0) continue;
        const opts: [number, number, number][] = [];
        for (let v = 0; v < N; v++) if (ok(r, c, v)) opts.push([r, c, v]);
        if (!best || opts.length < best.length) best = opts;
        if (opts.length <= 1) break;
      }
    if (!best) {
      found++;
      return;
    }
    if (best.length > 1) {
      for (let u = 0; u < 3 * N && best.length > 1; u++)
        for (let v = 0; v < N; v++) {
          if (unitHas(u, v)) continue;
          const opts: [number, number, number][] = [];
          for (let k = 0; k < N; k++) {
            const [r, c] = unitCell(u, k);
            if (grid[r * N + c] < 0 && ok(r, c, v)) opts.push([r, c, v]);
          }
          if (opts.length < best.length) best = opts;
          if (opts.length <= 1) break;
        }
    }
    for (const [r, c, v] of best) {
      set(r, c, v, 1);
      search();
      set(r, c, v, 0);
      if (found >= limit || nodes > maxNodes) return;
    }
  };
  search();
  return nodes > maxNodes ? -1 : found;
}
