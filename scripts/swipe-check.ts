// Builds nothing: run `npm run build` first. Serves dist/ and, in headless Chromium at a phone
// viewport with touch, swipes the box close-up in all four directions with real touch events
// (through the Chrome DevTools protocol, so the browser's own scroll and pointercancel handling
// applies). Swipes start on the grid, on a margin and on the locator, in both modes. The arrow keys
// are checked too. Exits
// non-zero if any swipe fails to move to the expected box.
import { chromium, type CDPSession, type Page } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4318, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' });
const browser = await chromium.launch();
let failures = 0;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => {
    console.log(`PAGE ERROR: ${e.message}`);
    failures++;
  });
  await page.goto('http://127.0.0.1:4318/');
  await page.waitForFunction(() => (window as any).huefield?.game, null, { timeout: 120000 });
  const cdp = await context.newCDPSession(page);

  const swipe = async (cdp: CDPSession, x: number, y: number, dx: number, dy: number) => {
    const steps = 8;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let k = 1; k <= steps; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * k) / steps, y: y + (dy * k) / steps }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(60);
  };

  const centre = async (p: Page, selector: string) => {
    const box = (await p.locator(selector).first().boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  for (const cheater of [false, true]) {
    // Box 15 (index 14) is away from every edge. An empty cell in it is selected so the
    // page is as tall as it gets and the view can scroll.
    const reset = () =>
      page.evaluate(() => {
        const app = (window as any).huefield;
        app.currentBox = 14;
        app.selected = Array.from(app.game.board as Int8Array).findIndex(
          (v, k) => v < 0 && Math.floor(k / 216) * 6 + Math.floor((k % 36) / 6) === 14,
        );
        app.render();
      });
    await page.evaluate((c) => {
      const app = (window as any).huefield;
      app.setSettings({ cheater: c });
      app.setView('box');
    }, cheater);
    await reset();
    const scrollable = await page.locator('#views').evaluate((el) => el.scrollHeight > el.clientHeight);
    console.log(`cheater=${cheater}: view ${scrollable ? 'scrolls' : 'fits without scrolling'}`);
    const targets = { grid: '.boxBoard .cell', margin: '.boxBoard .rowMargin', locator: '.boxHead .locator' };
    // Swipe left reaches the box on the right, as when paging.
    const moves: [string, number, number, number][] = [
      ['left', -140, 0, 1],
      ['right', 140, 0, -1],
      ['up', 0, -140, 6],
      ['down', 0, 140, -6],
    ];
    for (const [where, sel] of Object.entries(targets)) {
      for (const [name, dx, dy, step] of moves) {
        const before = await page.evaluate(() => (window as any).huefield.currentBox);
        const scrollBefore = await page.locator('#views').evaluate((el) => el.scrollTop);
        const pt = await centre(page, sel);
        // Keep horizontal swipes inside the area: start them from the middle of the board.
        await swipe(cdp, dx ? 195 : pt.x, pt.y, dx, dy);
        const after = await page.evaluate(() => (window as any).huefield.currentBox);
        const scrollAfter = await page.locator('#views').evaluate((el) => el.scrollTop);
        const ok = after === before + step && scrollAfter === scrollBefore;
        if (!ok) failures++;
        console.log(`${ok ? 'ok  ' : 'FAIL'} cheater=${cheater} ${where} swipe ${name}: box ${before + 1} -> ${after + 1}${scrollAfter !== scrollBefore ? ` (page scrolled ${scrollBefore} -> ${scrollAfter})` : ''}`);
        await reset();
      }
    }
  }
  // The arrow keys still move between boxes.
  await page.keyboard.press('ArrowRight');
  const viaKey = await page.evaluate(() => (window as any).huefield.currentBox);
  if (viaKey !== 15) failures++;
  console.log(`${viaKey === 15 ? 'ok  ' : 'FAIL'} arrow key: box 15 -> ${viaKey + 1}`);
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
console.log(failures ? `${failures} failed` : 'all swipes ok');
process.exit(failures ? 1 : 0);
