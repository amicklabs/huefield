// Builds nothing: run `npm run build` first. Serves dist/, starts a fresh puzzle from a fixed
// seed at the default difficulty in headless Chromium at a phone viewport, and plays real
// moves picked by the game's own singles solver. Saves a numbered "how to play" screenshot
// walkthrough to docs/walkthrough/ and prints what each step shows.
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';
import { config } from '../src/config';

// WALKTHROUGH_OUT saves the screenshots elsewhere, for checking a change without touching the docs.
const OUT = process.env.WALKTHROUGH_OUT ?? 'docs/walkthrough';
const SEED = process.argv[2] ?? 'walkthrough';
mkdirSync(OUT, { recursive: true });

const server = await preview({ preview: { port: 4318, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' });
const url = 'http://127.0.0.1:4318/';
const browser = await chromium.launch();

const notes: Record<string, unknown> = {};

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  // tsx wraps named functions in __name(); define it in the page so evaluate() callbacks run.
  await context.addInitScript(() => ((globalThis as any).__name = (f: unknown) => f));
  const page = await context.newPage();
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  page.on('pageerror', (e) => logs.push(`PAGE ERROR: ${e.message}`));

  // Fresh context, so storage starts empty. Wait for the first random puzzle, then
  // replace it with the fixed seed at the default difficulty.
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window as any).huefield?.game, null, { timeout: 120000 });
  // The walkthrough shows every kind of help, so it runs in cheater mode with hints and names on.
  await page.evaluate(() => (window as any).huefield.setSettings({ cheater: true, hints: true, colourNames: true }));
  await page.evaluate(
    ([seed, share]) => (window as any).huefield.newGame(seed, share),
    [SEED, config.generator.targetGivenShare] as const,
  );
  await page.waitForFunction((seed) => (window as any).huefield.game.seed === seed, SEED);


  // Shared in-page helper: play real singles from the game's solver until box b has one
  // empty cell left. Singles inside the box come first, then singles that share a row or
  // column with one of its gaps, then singles in its band or stack, then anything.
  await page.evaluate(() => {
    (window as any).playTowardsBox = (g: any, b: number) => {
      const boxOf = (i: number) => Math.floor(i / 216) * 6 + Math.floor((i % 36) / 6);
      const r0 = Math.floor(b / 6) * 6;
      const c0 = (b % 6) * 6;
      const emptiesIn = () => {
        const out: number[] = [];
        for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (g.board[(r0 + r) * 36 + c0 + c] < 0) out.push((r0 + r) * 36 + c0 + c);
        return out;
      };
      let placed = 0;
      for (let k = 0; k < 1300; k++) {
        const left = emptiesIn();
        if (left.length <= 1) return { placed, last: left[0] ?? -1 };
        const rows = new Set(left.map((i) => Math.floor(i / 36)));
        const cols = new Set(left.map((i) => i % 36));
        const singles = g.singles() as { cell: number; symbol: number }[];
        const choice =
          singles.find((s) => boxOf(s.cell) === b) ||
          singles.find((s) => rows.has(Math.floor(s.cell / 36)) || cols.has(s.cell % 36)) ||
          singles.find((s) => Math.floor(boxOf(s.cell) / 6) === Math.floor(b / 6) || boxOf(s.cell) % 6 === b % 6) ||
          singles[0];
        if (!choice) break;
        if (!g.place(choice.cell, choice.symbol).ok) throw new Error('solver single was wrong');
        placed++;
      }
      return { placed: Infinity, last: -1 };
    };
  });

  const shot = async (p: Page, name: string, wait = 300) => {
    await p.waitForTimeout(wait);
    await p.screenshot({ path: `${OUT}/${name}.png` });
    console.log(`saved ${OUT}/${name}.png`);
  };

  // Pick the box to teach in, using the game's singles solver:
  // a ready box with at least two symbols that have only one possible cell in the box
  // (hidden singles in the box), so one can be placed and another shown with Spotlight.
  const plan = await page.evaluate(() => {
    const app = (window as any).huefield;
    const g = app.game;
    const boxOf = (i: number) => Math.floor(i / 216) * 6 + Math.floor((i % 36) / 6);
    const boxCells = (b: number) => {
      const r0 = Math.floor(b / 6) * 6;
      const c0 = (b % 6) * 6;
      const out: number[] = [];
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) out.push((r0 + r) * 36 + c0 + c);
      return out;
    };
    let best: any = null;
    for (const b of g.readyBoxes() as Set<number>) {
      const empties = boxCells(b).filter((i) => g.board[i] < 0);
      const present = new Set(boxCells(b).map((i) => g.board[i]).filter((v: number) => v >= 0));
      const hidden: { cell: number; symbol: number; naked: boolean }[] = [];
      for (let s = 0; s < 36; s++) {
        if (present.has(s)) continue;
        const mask = g.spotlight(s);
        const spots = empties.filter((i) => mask[i]);
        if (spots.length === 1) hidden.push({ cell: spots[0], symbol: s, naked: g.candidates(spots[0]).size === 1 });
      }
      const distinctCells = new Set(hidden.map((x) => x.cell));
      if (distinctCells.size < 2) continue;
      if (!hidden.some((x) => !x.naked)) continue;
      // Prefer the box that a short run of real moves can finish, so the map at the end
      // still shows a partly played puzzle.
      const sim = g.constructor.fromSave(g.toSave());
      const cost = (window as any).playTowardsBox(sim, b).placed;
      if (!best || cost < best.cost) best = { box: b, empties: empties.length, hidden, cost };
    }
    if (!best) throw new Error('no suitable box');
    const pure = best.hidden.filter((x: any) => !x.naked);
    const a = pure[0] ?? best.hidden[0];
    const spot = best.hidden.find((x: any) => x.cell !== a.cell && x.symbol !== a.symbol);
    return { box: best.box, empties: best.empties, a, spot, readyCount: g.readyBoxes().size, filled: g.filled, boxOfA: boxOf(a.cell) };
  });
  console.log('plan', JSON.stringify(plan));
  notes.plan = plan;
  const B = plan.box;
  const A = plan.a as { cell: number; symbol: number };
  const S = plan.spot as { cell: number; symbol: number };

  const cellLoc = (i: number) => page.locator('.boxBoard .cell').nth(((Math.floor(i / 36) % 6) * 6) + (i % 36) % 6);
  const colourBtn = (c: number) => page.locator('.pickRow.colours .pick').nth(c);
  const shapeBtn = (s: number) => page.locator('.pickRow.shapes .pick').nth(s);

  // 1. World map on a fresh game.
  await page.click('.tabs button[data-view=map]');
  await shot(page, '01-map-fresh');

  // 2. Tap the chosen ready box on the map to open it.
  const rect = await page.evaluate((b) => (window as any).huefield.mapCanvas.boxRect(b), B);
  const cb = (await page.locator('canvas.mapCanvas').boundingBox())!;
  await page.mouse.click(cb.x + rect.x + rect.s / 2, cb.y + rect.y + rect.s / 2);
  await page.waitForFunction((b) => (window as any).huefield.view === 'box' && (window as any).huefield.currentBox === b, B);
  await shot(page, '02-box-open');

  // 3. Select the cell that holds a hidden single.
  await cellLoc(A.cell).click();
  await shot(page, '03-cell-selected');

  // 4. Pick its colour: the margins fade every other colour.
  await colourBtn(Math.floor(A.symbol / 6)).click();
  await shot(page, '04-colour-picked');

  // 5. Pick the shape: it lands.
  await shapeBtn(A.symbol % 6).click();
  await shot(page, '05-placed', 250);

  // 6. A wrong placement bounces back. Use a symbol that is still a candidate for the
  // cell but isn't its answer, so it's a plausible slip.
  const wrong = await page.evaluate(
    ([b, avoid]) => {
      const app = (window as any).huefield;
      const g = app.game;
      const r0 = Math.floor(b / 6) * 6;
      const c0 = (b % 6) * 6;
      let pick: any = null;
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 6; c++) {
          const i = (r0 + r) * 36 + c0 + c;
          if (g.board[i] >= 0 || avoid.includes(i)) continue;
          const cand = [...g.candidates(i)].filter((s: number) => s !== g.solution[i]);
          if (cand.length && (!pick || cand.length < pick.n)) pick = { cell: i, symbol: cand[0], n: cand.length, answer: g.solution[i] };
        }
      return pick;
    },
    [B, [S.cell]] as const,
  );
  notes.wrong = wrong;
  await cellLoc(wrong.cell).click();
  await colourBtn(Math.floor(wrong.symbol / 6)).click();
  await shapeBtn(wrong.symbol % 6).click();
  await page.waitForTimeout(90);
  await page.screenshot({ path: `${OUT}/06-wrong-bounces.png` });
  console.log(`saved ${OUT}/06-wrong-bounces.png`);
  await page.waitForTimeout(700);
  // Deselect.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.selected = -1;
    app.pickColour = -1;
    app.render();
  });

  // 7. Select the empty cell with the fewest possibilities (not the Spotlight target): the
  // "Could be" line and panel list them for free, and only those shapes light up.
  const xr = await page.evaluate(
    ([b, avoid]) => {
      const g = (window as any).huefield.game;
      const r0 = Math.floor(b / 6) * 6;
      const c0 = (b % 6) * 6;
      let pick: any = null;
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 6; c++) {
          const i = (r0 + r) * 36 + c0 + c;
          if (g.board[i] >= 0 || avoid.includes(i)) continue;
          const n = g.candidates(i).size;
          if (n >= 2 && (!pick || n < pick.n)) pick = { cell: i, n, cands: [...g.candidates(i)], answer: g.solution[i] };
        }
      return pick;
    },
    [B, [S.cell]] as const,
  );
  notes.could = xr;
  await cellLoc(xr.cell).click();
  await shot(page, '07a-could-be');
  await colourBtn(Math.floor(xr.answer / 6)).click();
  await shot(page, '07b-could-be-colour');
  // Leave it unplaced and deselect.
  await cellLoc(xr.cell).click();
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.pickColour = -1;
    app.render();
  });

  // 7c. With no cell selected, pick a colour: the shapes light up where the box still needs them.
  await colourBtn(Math.floor(S.symbol / 6)).click();
  await shot(page, '07c-box-needs');
  // 7d. Tap a missing shape: the free box check greys the cells where it can't go.
  await shapeBtn(S.symbol % 6).click();
  notes.check = await page.evaluate(
    ([b, s]) => (window as any).huefield.game.boxCheck(b, s),
    [B, S.symbol] as const,
  );
  await shot(page, '07d-box-check');
  // 7e. Tap the cell that's left: the check clears and now the shape places instead of checking.
  await cellLoc(S.cell).click();
  await shot(page, '07e-check-then-select');
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.selected = -1;
    app.pickColour = -1;
    app.checkSymbol = -1;
    app.render();
  });

  // 8. Spotlight a symbol that has a single spot left in this box.
  notes.spotChargesBefore = await page.evaluate(() => (window as any).huefield.game.charges);
  await page.click('.tool:has-text("Spotlight")');
  await colourBtn(Math.floor(S.symbol / 6)).click();
  await shapeBtn(S.symbol % 6).click();
  await shot(page, '08-spotlight');

  // 9. The cross view for the same box, with the spotlight still on.
  await page.click('.tabs button[data-view=cross]');
  await shot(page, '09a-cross', 500);
  await page.click('button[aria-label="Zoom in"]');
  await shot(page, '09b-cross-zoom', 500);
  await page.click('button[aria-label="Zoom out"]');

  // 10. Play real moves (singles from the solver) until this box has one cell left, then
  // make that last move by tapping, to see the celebration.
  await page.click('.tabs button[data-view=box]');
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.spotSymbol = -1;
    app.spotMask = null;
    app.render();
  });
  const auto = await page.evaluate((b) => {
    const app = (window as any).huefield;
    const g = app.game;
    const r = (window as any).playTowardsBox(g, b);
    app.save();
    app.render();
    return { ...r, symbol: g.solution[r.last] };
  }, B);
  notes.auto = auto;
  await cellLoc(auto.last).click();
  await shot(page, '10a-last-cell', 200);
  await colourBtn(Math.floor(auto.symbol / 6)).click();
  await shapeBtn(auto.symbol % 6).click();
  await shot(page, '10b-box-complete', 350);

  // 11. The map afterwards.
  await page.waitForTimeout(2500);
  await page.click('.tabs button[data-view=map]');
  await shot(page, '11-map-after');
  notes.end = await page.evaluate(() => {
    const g = (window as any).huefield.game;
    return { filled: g.filled, ready: g.readyBoxes().size, charges: g.charges, placements: g.placements, mistakes: g.mistakes };
  });

  console.log('NOTES ' + JSON.stringify(notes));
  const errors = logs.filter((l) => l.startsWith('PAGE ERROR'));
  if (errors.length) console.log(errors.join('\n'));
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
