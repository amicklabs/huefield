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

  await page.click('.tabs button[data-view=cross]');
  await shot(page, 'cross');
  await page.click('button[aria-label="Zoom in"]');
  await shot(page, 'cross-zoom');

  // Box close-up: select an empty cell, X-ray it, pick a colour.
  await page.click('.tabs button[data-view=box]');
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.game.charges = 6;
    app.game.streak = 4;
    // Open a box that still has a few gaps and a move ready.
    const ready = [...app.game.readyBoxes()] as number[];
    ready.sort((a, b) => app.game.boxFilled(a) - app.game.boxFilled(b));
    app.currentBox = ready[0];
    app.render();
  });
  const empty = page.locator('.boxBoard .cell:not(.given):not(:has(svg))').first();
  await empty.click();
  await page.click('.tool:has-text("X-ray")');
  const colour = await page.evaluate(() => {
    const app = (window as any).huefield;
    return Math.floor(app.game.solution[app.selected] / 6);
  });
  await page.locator('.pickRow.colours .pick').nth(colour).click();
  await shot(page, 'box');

  // Spotlight the symbol of a ready single in this box.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.selected = -1;
    app.pickColour = -1;
    app.render();
  });
  await page.click('.tool:has-text("Spotlight")');
  const sym = await page.evaluate(() => {
    const app = (window as any).huefield;
    const s = app.game.singles().find((x: any) => Math.floor(x.cell / 216) * 6 + Math.floor((x.cell % 36) / 6) === app.currentBox);
    return s ? s.symbol : app.game.singles()[0].symbol;
  });
  await page.locator('.pickRow.colours .pick').nth(Math.floor(sym / 6)).click();
  await page.locator('.pickRow.shapes .pick').nth(sym % 6).click();
  await page.click('.tool:has-text("Compass")');
  await shot(page, 'box-tools');

  // Bounce: a wrong placement.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.spotSymbol = -1;
    app.render();
  });
  await empty.click();
  const wrong = await page.evaluate(() => {
    const app = (window as any).huefield;
    return (app.game.solution[app.selected] + 1) % 36;
  });
  await page.locator('.pickRow.colours .pick').nth(Math.floor(wrong / 6)).click();
  await page.locator('.pickRow.shapes .pick').nth(wrong % 6).click();
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${OUT}/box-bounce.png` });
  console.log(`saved ${OUT}/box-bounce.png`);

  // Combo celebration: fill a box that is one move from done and also completes lines.
  await page.evaluate(() => {
    const app = (window as any).huefield;
    app.celebrate('Combo ×2', 'Box 2·3 + Row 9', 4, 2);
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
