// Builds nothing: run `npm run build` first. Serves dist/, plays part of a puzzle in
// headless Chromium at a phone viewport and saves screenshots of each view to
// docs/screenshots/. Also checks the service worker and an offline reload.
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';

const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const server = await preview({ preview: { port: 4317, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' });
const url = 'http://127.0.0.1:4317/';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  page.on('pageerror', (e) => logs.push(`PAGE ERROR: ${e.message}`));

  await page.goto(url);
  await page.waitForFunction(() => (window as any).huefield?.game, null, { timeout: 120000 });
  console.log(logs.filter((l) => l.includes('[huefield]')).join('\n'));

  // Play some correct moves using the singles the game can see, to fill part of the board.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    const g = app.game;
    for (let k = 0; k < 260; k++) {
      const s = g.singles()[0];
      if (!s) break;
      g.place(s.cell, s.symbol);
    }
    app.save();
    app.render();
  });

  const shot = async (p: Page, name: string) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${OUT}/${name}.png` });
    console.log(`saved ${OUT}/${name}.png`);
  };

  await page.click('.tabs button[data-view=map]');
  await shot(page, 'map');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('#views').evaluate((el) => (el.scrollTop = 10000));
  await shot(page, 'map-collection');
  await page.locator('#views').evaluate((el) => (el.scrollTop = 0));

  // Box close-up: pick the colour and shape of a ready single in a box with a few gaps.
  await page.click('.tabs button[data-view=box]');
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.game.streak = 4;
    // Open a box that still has a few gaps and a move ready.
    const ready = [...app.game.readyBoxes()] as number[];
    ready.sort((a, b) => app.game.boxFilled(a) - app.game.boxFilled(b));
    app.currentBox = ready[0];
    app.render();
  });
  const single = await page.evaluate(() => {
    const app = (window as any).huefield;
    return app.game.singles().find((x: any) => Math.floor(x.cell / 216) * 6 + Math.floor((x.cell % 36) / 6) === app.currentBox);
  });
  await page.locator('.pickRow.colours .pick').nth(Math.floor(single.symbol / 6)).click();
  await page.locator('.pickRow.shapes .pick').nth(single.symbol % 6).click();
  await shot(page, 'box');

  // The same pick in cheater mode greys the cells where it can't go; the Compass is on. Then
  // the same pick on the Map.
  await page.evaluate(() => (window as any).huefield.setSettings({ cheater: true }));
  await page.click('.compassBtn');
  await shot(page, 'box-check');
  await page.click('.tabs button[data-view=map]');
  await shot(page, 'map-check');
  await page.click('.tabs button[data-view=box]');

  // Bounce: a wrong placement, tapping an empty cell with the wrong symbol picked.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.compassBox = -1;
    app.setSettings({ cheater: false });
  });
  const empty = page.locator('.boxBoard .cell:not(.given):not(:has(svg))').first();
  await page.evaluate(() => {
    const app = (window as any).huefield;
    const b = app.currentBox;
    const cell = Array.from(app.game.board as Int8Array).findIndex(
      (v, k) => v < 0 && Math.floor(k / 216) * 6 + Math.floor((k % 36) / 6) === b,
    );
    const wrong = Array.from({ length: 36 }, (_, s) => s)
      .find((s) => s !== app.game.solution[cell] && !app.game.boxHas(b, s))!;
    app.pickColour = Math.floor(wrong / 6);
    app.checkSymbol = wrong;
    app.render();
  });
  await empty.click();
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${OUT}/box-bounce.png` });
  console.log(`saved ${OUT}/box-bounce.png`);

  // Combo celebration: fill a box that is one move from done and also completes lines.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.celebrate('Combo ×2', 'Box 9 + Row 9', 4, 2);
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/celebration.png` });
  console.log(`saved ${OUT}/celebration.png`);

  // Service worker and offline reload with the saved game.
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  const filledBefore = await page.evaluate(() => (window as any).huefield.game.filled);
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => (window as any).huefield?.game, null, { timeout: 20000 });
  const filledAfter = await page.evaluate(() => (window as any).huefield.game.filled);
  await context.setOffline(false);
  console.log(`service worker active: ${sw}; offline reload kept progress: ${filledBefore === filledAfter} (${filledAfter} cells)`);

  // Generation time in the browser worker at the hardest setting (target share 0).
  for (const seed of ['w1', 'w2', 'w3']) {
    await page.evaluate((sd) => (window as any).huefield.newGame(sd, 0), seed);
  }
  console.log(logs.filter((l) => l.includes('[huefield] generated seed=w')).join('\n'));
  const errors = logs.filter((l) => l.startsWith('PAGE ERROR'));
  if (errors.length) console.log(errors.join('\n'));
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
