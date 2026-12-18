// Builds nothing: run `npm run build` first. Serves dist/ and, in headless Chromium at a phone
// viewport with touch, drags the box grid with real touch events (through the Chrome DevTools
// protocol, so the browser's own scroll and pointercancel handling applies), paced so the
// release speed is known. Swipes start on the grid, on a margin and on the locator, in all four
// directions and both modes, with a symbol picked, and must move exactly one box and never place
// it. Then: mid-drag the grid follows the finger with the neighbour in view while the margins
// stay put; a small drag held still springs back; a fast flick travels more than one box; the
// board edge resists and holds. A correct tap must save the symbol, ignore extra input as the
// box shrinks and return to the Map with the move traced. Exits non-zero on any failure.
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

  /**
   * Drag by (dx, dy) in `steps` moves `stepMs` apart, then hold still for `holdMs` before
   * letting go (unless `release` is false). `during` runs after the last move, finger still down.
   */
  const swipe = async (
    cdp: CDPSession, x: number, y: number, dx: number, dy: number,
    { steps = 8, stepMs = 25, holdMs = 0, release = true, during }: { steps?: number; stepMs?: number; holdMs?: number; release?: boolean; during?: () => Promise<void> } = {},
  ) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let k = 1; k <= steps; k++) {
      await page.waitForTimeout(stepMs);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * k) / steps, y: y + (dy * k) / steps }] });
    }
    if (during) {
      await page.waitForTimeout(50);
      await during();
    }
    if (holdMs) await page.waitForTimeout(holdMs);
    if (!release) return;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settled();
  };
  const settled = async () => {
    await page.waitForFunction(() => {
      const app = (window as any).huefield;
      return !app.drag && !app.settling;
    });
    await page.waitForTimeout(30);
  };

  const centre = async (p: Page, selector: string) => {
    const box = (await p.locator(selector).first().boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  for (const cheater of [false, true]) {
    // Box 15 (index 14) is away from every edge. A symbol is picked, the answer to one of its
    // empty cells, so a swipe that turned into a tap would place it.
    const reset = () =>
      page.evaluate(() => {
        const app = (window as any).huefield;
        app.currentBox = 14;
        const cell = Array.from(app.game.board as Int8Array).findIndex(
          (v, k) => v < 0 && Math.floor(k / 216) * 6 + Math.floor((k % 36) / 6) === 14,
        );
        const s = app.game.solution[cell];
        app.pickColour = Math.floor(s / 6);
        app.checkSymbol = s;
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
    const targets = { grid: '.boxBoard .cell', margin: '.boxBoard .rowMargin', locator: '#boxView .boxHead .locator' };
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
        const filledBefore = await page.evaluate(() => (window as any).huefield.game.filled);
        const scrollBefore = await page.locator('#views').evaluate((el) => el.scrollTop);
        const pt = await centre(page, sel);
        // Keep horizontal swipes inside the area: start them from the middle of the board.
        await swipe(cdp, dx ? 195 : pt.x, pt.y, dx, dy);
        const after = await page.evaluate(() => (window as any).huefield.currentBox);
        const scrollAfter = await page.locator('#views').evaluate((el) => el.scrollTop);
        const filledAfter = await page.evaluate(() => (window as any).huefield.game.filled);
        const ok = after === before + step && scrollAfter === scrollBefore && filledAfter === filledBefore;
        if (!ok) failures++;
        console.log(`${ok ? 'ok  ' : 'FAIL'} cheater=${cheater} ${where} swipe ${name}: box ${before + 1} -> ${after + 1}${scrollAfter !== scrollBefore ? ` (page scrolled ${scrollBefore} -> ${scrollAfter})` : ''}${filledAfter !== filledBefore ? ' (placed a symbol)' : ''}`);
        await reset();
      }
    }
  }
  // How the drag feels. Start each on an empty cell whose answer is picked, so a drag that
  // turned into a tap would place it.
  const check = (ok: boolean, what: string) => {
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  };
  const openAt = (box: number) =>
    page.evaluate((b) => {
      const app = (window as any).huefield;
      app.currentBox = b;
      const cell = Array.from(app.game.board as Int8Array).findIndex(
        (v, k) => v < 0 && Math.floor(k / 216) * 6 + Math.floor((k % 36) / 6) === b,
      );
      const s = app.game.solution[cell];
      app.pickColour = Math.floor(s / 6);
      app.checkSymbol = s;
      app.render();
      return (Math.floor(cell / 36) % 6) * 6 + (cell % 36) % 6;
    }, box);
  const now = () => page.evaluate(() => ({ box: (window as any).huefield.currentBox, filled: (window as any).huefield.game.filled, release: JSON.stringify((window as any).huefield.lastRelease) }));
  const rects = () =>
    page.evaluate(() =>
      ['.boxBoard .rowMargin', '.boxBoard .colMargin', '.gridViewport', '#boxView .locator'].map((sel) => {
        const r = document.querySelector(sel)!.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)).join(',');
      }).join(' '),
    );
  const trackX = () =>
    page.evaluate(() => {
      const t = getComputedStyle(document.querySelector('.gridTrack')!).transform;
      return t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41;
    });

  // Mid-drag: the grid has followed the finger, the box to the right shows in the window, and
  // the margins, the window and the locator haven't moved. Held still and let go short of
  // halfway, it springs back.
  {
    const nth = await openAt(14);
    const start = await now();
    const before = await rects();
    const at = await centre(page, `.boxBoard .cell >> nth=${nth}`);
    let mid = { x: 0, neighbour: false, panels: 0, same: false };
    await swipe(cdp, at.x, at.y, -110, 0, {
      steps: 10, stepMs: 30, holdMs: 250,
      during: async () => {
        const x = await trackX();
        const panels = await page.locator('.gridTrack > .boxGrid').count();
        const neighbour = await page.evaluate(() => {
          const v = document.querySelector('.gridViewport')!.getBoundingClientRect();
          return Array.from(document.querySelectorAll('.gridTrack > .boxGrid[aria-hidden]')).some((p) => {
            const r = p.getBoundingClientRect();
            return r.left < v.right - 20 && r.right > v.right - 1 && r.left > v.left;
          });
        });
        mid = { x, neighbour, panels, same: (await rects()) === before };
      },
    });
    check(mid.x < -80 && mid.x > -110, `mid-drag the grid follows the finger (${mid.x.toFixed(0)} px for a 110 px drag less the slop)`);
    check(mid.neighbour && mid.panels === 3, `mid-drag the next box slides into view (${mid.panels} grids on the track)`);
    check(mid.same, 'mid-drag the margins, the window and the locator stay put');
    const after = await now();
    check(after.box === start.box, `a small drag held still springs back (box ${start.box + 1} -> ${after.box + 1}, release ${after.release})`);
    check(after.filled === start.filled, 'a drag that started on the answer cell placed nothing');
    check((await page.locator('.gridTrack > .boxGrid').count()) === 1 && (await trackX()) === 0, 'after springing back, one grid at rest');
  }

  // A short, slow swipe moves exactly one box.
  {
    const nth = await openAt(14);
    const start = await now();
    const at = await centre(page, `.boxBoard .cell >> nth=${nth}`);
    await swipe(cdp, at.x, at.y, 0, -96, { steps: 6, stepMs: 12 });
    const after = await now();
    check(after.box === start.box + 6 && after.filled === start.filled, `a slow, short swipe up moves one box (box ${start.box + 1} -> ${after.box + 1}, release ${after.release})`);
  }

  // A fast flick carries on for more than one box and settles on a whole box.
  {
    const nth = await openAt(12);
    const start = await now();
    const at = await centre(page, `.boxBoard .cell >> nth=${nth}`);
    await swipe(cdp, at.x, at.y, -240, 0, { steps: 3, stepMs: 1 });
    const after = await now();
    const row = (b: number) => Math.floor(b / 6);
    check(after.box - start.box > 1 && row(after.box) === row(start.box) && after.filled === start.filled, `a fast flick left travels more than one box (box ${start.box + 1} -> ${after.box + 1}, release ${after.release})`);
    check((await trackX()) === 0, 'the flick settles with the grid on a whole box');
  }

  // At the board edge the grid resists and the box stays.
  {
    const nth = await openAt(12);
    const start = await now();
    const at = await centre(page, `.boxBoard .cell >> nth=${nth}`);
    let x = 0;
    await swipe(cdp, at.x, at.y, 140, 0, { steps: 4, stepMs: 12, during: async () => { x = await trackX(); } });
    const after = await now();
    check(x > 0 && x < 60, `at the left edge the grid gives only a little (${x.toFixed(0)} px for a 140 px drag)`);
    check(after.box === start.box && after.filled === start.filled, `a flick off the board edge stays on box ${after.box + 1}`);
  }
  await openAt(14);

  // The arrow keys still move between boxes.
  await page.keyboard.press('ArrowRight');
  const viaKey = await page.evaluate(() => (window as any).huefield.currentBox);
  if (viaKey !== 15) failures++;
  console.log(`${viaKey === 15 ? 'ok  ' : 'FAIL'} arrow key: box 15 -> ${viaKey + 1}`);

  // Start with an empty cell in box 16.
  const target = await page.evaluate(() => {
    const app = (window as any).huefield;
    app.pickColour = -1;
    app.pickShape = -1;
    app.checkSymbol = -1;
    app.render();
    const b = app.currentBox;
    const cell = Array.from(app.game.board as Int8Array).findIndex(
      (v, k) => v < 0 && Math.floor(k / 216) * 6 + Math.floor((k % 36) / 6) === b,
    );
    return { box: b, cell, nth: (Math.floor(cell / 36) % 6) * 6 + (cell % 36) % 6, symbol: app.game.solution[cell] };
  });
  const at = await centre(page, `.boxBoard .cell >> nth=${target.nth}`);
  const state = () => page.evaluate((c) => ({ v: (window as any).huefield.game.board[c], filled: (window as any).huefield.game.filled }), target.cell);
  const start = await state();
  await page.touchscreen.tap(at.x, at.y);
  check((await state()).filled === start.filled, 'tap with nothing picked places nothing');
  await page.evaluate((s) => {
    const app = (window as any).huefield;
    app.pickColour = Math.floor(s / 6);
    app.checkSymbol = s;
    app.render();
  }, target.symbol);
  const flight = page.locator('.placementFlight');
  const trace = page.locator('#mapView .moveTrace');
  const saved = () => page.evaluate(() => JSON.stringify((window as any).huefield.game.toSave()));
  const otherColour = await centre(page, `.colourPick >> nth=${(Math.floor(target.symbol / 6) + 1) % 6}`);
  await page.touchscreen.tap(at.x, at.y);
  await flight.waitFor({ state: 'attached' });
  const placed = await state();
  check(placed.v === target.symbol && placed.filled === start.filled + 1, 'tap with the right symbol picked places it');
  const afterPlace = await saved();
  check((await page.evaluate(() => localStorage.getItem('huefield:v1'))) === afterPlace, 'the move is saved before the box lands');
  check(!(await trace.isVisible()), 'the trace waits for the box to land');

  // Tap the screen directly. A locator tap would wait for the animation to finish.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await page.touchscreen.tap(otherColour.x, otherColour.y);
  await page.touchscreen.tap(195, 422);
  await flight.waitFor({ state: 'detached' });
  const landed = await page.evaluate(() => {
    const app = (window as any).huefield;
    return { view: app.view, box: app.currentBox, symbol: app.checkSymbol };
  });
  check(landed.view === 'map' && landed.box === target.box && landed.symbol === target.symbol &&
    (await saved()) === afterPlace, 'extra taps and keys during the return leave the move, box and pick alone');
  const picked = page.locator('.shapePick').nth(target.symbol % 6);
  check(await trace.isVisible() && await picked.evaluate((el) => el.classList.contains('on')), 'the Map traces the move and keeps its symbol picked');
  await picked.tap();
  check(!(await trace.isVisible()), 'the trace disappears when the symbol is cleared');
  await picked.tap();
  check(await trace.isVisible(), 'picking the symbol again brings its trace back');
  await page.reload();
  await trace.waitFor({ state: 'visible' });
  check((await saved()) === afterPlace && await picked.evaluate((el) => el.classList.contains('on')), 'reopening the Map restores the pick and trace');
  await page.locator('#mapView .locator').tap();
  check(await picked.isDisabled() && !(await page.locator('.shapePick.on').count()), 'the placed shape is inactive in this box');
  await page.locator('.boxBoard .cell').nth(target.nth).tap();
  check((await saved()) === afterPlace, 'tap on a filled cell does nothing');

  // Pick a missing symbol, then switch to a colour that already has that shape.
  const pair = await page.evaluate(() => {
    const app = (window as any).huefield;
    for (let b = 0; b < 36; b++) {
      for (let s = 0; s < 36; s++) {
        if (app.game.boxHas(b, s)) continue;
        for (let c = 0; c < 6; c++) {
          if (!app.game.boxHas(b, c * 6 + s % 6)) continue;
          app.pickColour = -1;
          app.checkSymbol = -1;
          app.openBox(b);
          return { colour: Math.floor(s / 6), shape: s % 6, other: c };
        }
      }
    }
    throw new Error('No pair of colours to check');
  });
  const colours = page.locator('.colourPick');
  const shape = page.locator('.shapePick').nth(pair.shape);
  await colours.nth(pair.colour).tap();
  await shape.tap();
  check(await shape.evaluate((el) => el.classList.contains('on')), 'a missing shape can be picked');
  await colours.nth(pair.other).tap();
  check(await shape.isDisabled() && !(await page.locator('.shapePick.on').count()) &&
    await colours.nth(pair.other).evaluate((el) => el.classList.contains('on')), 'switching to an existing symbol keeps only the colour');
  const beforeTap = await saved();
  await page.locator('.boxBoard .cell:not(:has(svg))').first().tap();
  check((await saved()) === beforeTap, 'an empty cell tap after the switch costs no mistake');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const next = await openAt(14);
  await page.locator('.boxBoard .cell').nth(next).tap();
  await trace.waitFor({ state: 'visible' });
  check(!(await flight.count()) && (await now()).filled === placed.filled + 1, 'reduced motion also returns to the Map with a trace');
} finally {
  await browser.close();
  await new Promise<void>((r) => server.httpServer.close(() => r()));
}
console.log(failures ? `${failures} failed` : 'all swipes ok');
process.exit(failures ? 1 : 0);
