// The app shell: header meter, the three views, tools, picker, celebrations and saving.

import { config, type ToolId } from '../config';
import { BOX, CELLS, N, boxOf, boxOrigin, cellAt, colourOf, missingInUnit, rowOf, colOf, symbolOf } from '../core/grid';
import type { Puzzle } from '../core/generator';
import { generateInWorker, randomSeed } from '../generate';
import { Game, type CellHelp, type PlaceResult, type SaveData } from '../game/state';
import { BoardCanvas } from './boardCanvas';
import { boxDirection, boxLabel, boxLocator, boxPlace } from './boxNames';
import { boxStatusText, cellHelpText, cellShortText } from './cellHelp';
import { pickerState, type Mode, type PickerState } from './pickerState';
import { rewardText } from './rewardText';
import { COLOURS, COLOUR_NAMES, SHAPE_NAMES, colourSwatch, symbolEl, symbolName, symbolSvg } from './symbols';

type View = 'map' | 'cross' | 'box';

const SAVE_KEY = 'huefield:v1';
const VIEW_KEY = 'huefield:view';

const TOOLS: { id: ToolId; name: string; help: string }[] = [
  { id: 'spotlight', name: 'Spotlight', help: 'Shade every cell on the whole board where a symbol cannot go' },
  { id: 'colourFilter', name: 'Filter', help: 'Show only placed symbols of one colour' },
  { id: 'compass', name: 'Compass', help: 'Point to the nearest box with a move you can find by scanning, marked on the map or not' },
];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { class?: string; dataset?: Record<string, string> } = {},
  ...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { class: cls, dataset, ...rest } = props;
  if (cls) el.className = cls;
  if (dataset) Object.assign(el.dataset, dataset);
  Object.assign(el, rest);
  for (const c of children) if (c) el.append(c);
  return el;
}

function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as SaveData) : null;
  } catch {
    return null;
  }
}

export class App {
  game!: Game;
  view: View = 'map';
  currentBox = 0;
  selected = -1;
  pickColour = -1;
  mode: Mode = 'place';
  spotSymbol = -1;
  /** Symbol the free box check is showing in the current box, or -1. */
  checkSymbol = -1;
  private spotMask: Uint8Array | null = null;
  filterColour = -1;
  compassBox = -1;
  crossZoom = 1;
  lastGenMs = 0;
  private bounce: { cell: number; symbol: number } | null = null;
  private flashBox = -1;
  private mapCanvas = new BoardCanvas('mapCanvas');
  private crossCanvas = new BoardCanvas('crossCanvas');
  private crossCentredFor = '';

  async start() {
    this.bindChrome();
    const save = loadSave();
    if (save?.v === 1) {
      this.game = Game.fromSave(save);
      try {
        const v = localStorage.getItem(VIEW_KEY) as View | null;
        if (v === 'map' || v === 'cross' || v === 'box') this.view = v;
      } catch {
        /* storage unavailable */
      }
      this.afterNewGame(false);
    } else {
      await this.newGame(randomSeed(), config.generator.targetGivenShare);
    }
  }

  // ---------- game lifecycle ----------

  async newGame(seed: string, share: number) {
    const loading = $('loading');
    loading.hidden = false;
    $('loadingText').textContent = `Building puzzle "${seed}"…`;
    const bar = $('loadingBar');
    bar.style.width = '0%';
    const { puzzle, ms } = await generateInWorker({ seed, share }, (done, total) => {
      bar.style.width = `${(100 * done) / total}%`;
    });
    this.lastGenMs = ms;
    console.info(`[huefield] generated seed=${seed} givens=${puzzle.givenCount} (${((100 * puzzle.givenCount) / CELLS).toFixed(1)}%) in ${ms.toFixed(0)} ms`);
    loading.hidden = true;
    this.startPuzzle(puzzle, share);
  }

  startPuzzle(puzzle: Puzzle, share: number) {
    this.game = Game.fromPuzzle(puzzle, share);
    this.afterNewGame(true);
  }

  private afterNewGame(fresh: boolean) {
    this.selected = -1;
    this.pickColour = -1;
    this.mode = 'place';
    this.spotSymbol = -1;
    this.spotMask = null;
    this.checkSymbol = -1;
    this.filterColour = -1;
    this.compassBox = -1;
    if (fresh) {
      // Start on the box with the most moves.
      this.currentBox = this.game.rankedBoxes()[0]?.box ?? 0;
      this.view = 'map';
    }
    this.save();
    this.render();
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.game.toSave()));
      localStorage.setItem(VIEW_KEY, this.view);
    } catch {
      /* storage unavailable: play continues unsaved */
    }
  }

  // ---------- chrome ----------

  private bindChrome() {
    document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.addEventListener('click', () => this.setView(b.dataset.view as View)),
    );
    $('menuBtn').addEventListener('click', () => this.openNewGame());
    window.addEventListener('resize', () => this.render());
    window.addEventListener('keydown', (e) => this.onKey(e));
    const fs = $('difficulty');
    config.generator.difficulties.forEach((d, k) => {
      const id = `diff${k}`;
      fs.append(
        h('label', { class: 'radio', htmlFor: id },
          h('input', { type: 'radio', name: 'difficulty', id, value: String(d.share) }),
          d.name,
        ),
      );
    });
    const dlg = $<HTMLDialogElement>('newGame');
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'start') return;
      const checked = dlg.querySelector<HTMLInputElement>('input[name=difficulty]:checked');
      const share = checked ? Number(checked.value) : config.generator.targetGivenShare;
      const seed = $<HTMLInputElement>('seedInput').value.trim() || randomSeed();
      void this.newGame(seed, share);
    });
  }

  private openNewGame() {
    const dlg = $<HTMLDialogElement>('newGame');
    const radios = dlg.querySelectorAll<HTMLInputElement>('input[name=difficulty]');
    let best = radios[0];
    radios.forEach((r) => {
      if (Math.abs(Number(r.value) - this.game.share) < Math.abs(Number(best.value) - this.game.share)) best = r;
    });
    best.checked = true;
    $<HTMLInputElement>('seedInput').value = '';
    $('genNote').textContent =
      `Current seed: ${this.game.seed}. ` +
      (this.lastGenMs ? `Last build took ${(this.lastGenMs / 1000).toFixed(1)} s. ` : '') +
      'Starting a new puzzle replaces the current one.';
    dlg.showModal();
  }

  setView(v: View) {
    this.view = v;
    this.mode = 'place';
    this.save();
    this.render();
  }

  private onKey(e: KeyboardEvent) {
    if ($<HTMLDialogElement>('newGame').open) return;
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
    };
    if (this.view === 'box' && dirs[e.key]) {
      e.preventDefault();
      this.moveBox(...dirs[e.key]);
    } else if (e.key === 'Escape') {
      this.mode = 'place';
      this.checkSymbol = -1;
      this.render();
    }
  }

  // ---------- rendering ----------

  render() {
    if (!this.game) return;
    this.renderHeader();
    document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => {
      const on = b.dataset.view === this.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    for (const v of ['map', 'cross', 'box'] as View[]) $(`${v}View`).hidden = v !== this.view;
    if (this.view === 'map') this.renderMap();
    else if (this.view === 'cross') this.renderCross();
    else this.renderBox();
  }

  private renderHeader() {
    const g = this.game;
    const pct = (100 * g.filled) / CELLS;
    $('overallBar').style.width = `${pct}%`;
    $('overallText').textContent = `${Math.floor(pct)}%`;
    const m = config.meter;
    const pips = h('div', { class: 'pips', title: `${g.charges} charges` });
    for (let k = 0; k < m.maxCharges; k++) pips.append(h('i', { class: k < g.charges ? 'on' : '' }));
    const next = h('div', { class: 'next', title: 'Progress to next charge' }, h('i'));
    (next.firstChild as HTMLElement).style.width = `${(100 * Math.min(g.points, m.pointsPerCharge)) / m.pointsPerCharge}%`;
    const meter = $('meter');
    meter.replaceChildren(
      h('div', { class: 'charges' }, h('b', { textContent: String(g.charges) }), pips, next),
      h('div', { class: 'streak' + (g.streak >= m.streakStart ? ' hot' : ''), textContent: `Streak ${g.streak}` }),
    );
    meter.setAttribute('aria-label', `${g.charges} charges, streak ${g.streak}`);
  }

  private spotlightMask(): Uint8Array | null {
    if (this.spotSymbol < 0) return null;
    this.spotMask ??= this.game.spotlight(this.spotSymbol);
    return this.spotMask;
  }

  private viewWidth(el: HTMLElement) {
    return Math.min(el.clientWidth || window.innerWidth, 560);
  }

  private renderMap() {
    const root = $('mapView');
    const g = this.game;
    const wrap = h('div', { class: 'mapWrap' });
    root.replaceChildren(wrap);
    const width = this.viewWidth(wrap);
    this.mapCanvas.layout(width, { gap: 4, margin: 7, barH: 5 });
    this.mapCanvas.draw(g, {
      showBox: () => true,
      currentBox: this.currentBox,
      ready: g.bestBoxes(),
      compassBox: this.compassBox,
      spotlight: this.spotlightMask(),
      filterColour: this.filterColour,
      progressBars: true,
    });
    wrap.append(this.mapCanvas.canvas);
    this.mapCanvas.canvas.onclick = (e) => {
      const r = this.mapCanvas.canvas.getBoundingClientRect();
      const b = this.mapCanvas.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (b >= 0) this.openBox(b);
    };
    this.mapCanvas.canvas.setAttribute('role', 'img');
    this.mapCanvas.canvas.setAttribute('aria-label', 'World map of 36 boxes. Tap a box to open it.');

    const boxesDone = Array.from({ length: N }, (_, b) => g.boxFilled(b) === N).filter(Boolean).length;
    const lines = g.completedLines();
    const linesDone = lines.rows.filter(Boolean).length + lines.cols.filter(Boolean).length;
    const moves = g.singles().length;

    root.append(
      h('div', { class: 'legend' },
        h('span', { class: 'key ready' }, 'Most moves'),
        h('span', { class: 'key done' }, 'Done'),
        h('span', { class: 'key line' }, 'Full line'),
        h('span', { class: 'key here' }, 'You are here'),
      ),
      h('div', { class: 'stats' },
        stat(`${g.filled}/${CELLS}`, 'cells'),
        stat(`${boxesDone}/36`, 'boxes'),
        stat(`${linesDone}/72`, 'lines'),
        stat(String(moves), moves === 1 ? 'move' : 'moves'),
      ),
      h('h3', { textContent: `Collection ${this.collectedCount()}/36` }),
      this.shelf(),
      h('p', { class: 'note' },
        `Seed ${g.seed}, ${g.givens.filter((v) => v >= 0).length} givens. Best streak ${g.bestStreak}, bounces ${g.mistakes}.`),
    );
  }

  private collectedCount() {
    let n = 0;
    for (let s = 0; s < N; s++) if (this.game.isCollected(s)) n++;
    return n;
  }

  private shelf() {
    const shelf = h('div', { class: 'shelf' });
    for (let s = 0; s < N; s++) {
      const got = this.game.isCollected(s);
      const count = this.game.symbolCount(s);
      const slot = h('div', { class: 'slot' + (got ? ' got' : ''), title: `${symbolName(s)}: ${count}/36` }, symbolEl(s));
      slot.append(h('small', { textContent: got ? '' : String(count) }));
      shelf.append(slot);
    }
    return shelf;
  }

  private renderCross() {
    const root = $('crossView');
    const b = this.currentBox;
    const band = (b / BOX) | 0;
    const stack = b % BOX;
    const scroller = h('div', { class: 'crossScroll' });
    const zoomOut = h('button', { class: 'small', textContent: '−', ariaLabel: 'Zoom out', disabled: this.crossZoom <= 1 });
    const zoomIn = h('button', { class: 'small', textContent: '+', ariaLabel: 'Zoom in', disabled: this.crossZoom >= 3 });
    const open = h('button', { class: 'small primary', textContent: `Open ${boxLabel(b)}` });
    zoomOut.onclick = () => this.setZoom(this.crossZoom - 1);
    zoomIn.onclick = () => this.setZoom(this.crossZoom + 1);
    open.onclick = () => this.openBox(b);
    root.replaceChildren(
      h('div', { class: 'crossBar' }, zoomOut, h('span', { class: 'zoom', textContent: `${this.crossZoom}×` }), zoomIn, open),
      scroller,
      h('p', { class: 'note' }, 'The box with its 6 rows and 6 columns: the 11 boxes that constrain it. Tap a box to centre on it, tap it again to open it. Zoom with the buttons and drag to pan.'),
    );
    const width = this.viewWidth(scroller);
    this.crossCanvas.layout(width, { gap: 4, margin: 7, barH: 0, zoom: this.crossZoom });
    this.crossCanvas.draw(this.game, {
      showBox: (x) => ((x / BOX) | 0) === band || x % BOX === stack,
      currentBox: b,
      ready: this.game.bestBoxes(),
      compassBox: this.compassBox,
      spotlight: this.spotlightMask(),
      filterColour: this.filterColour,
      progressBars: false,
    });
    scroller.append(this.crossCanvas.canvas);
    const c = this.crossCanvas.canvas;
    c.onclick = (e) => {
      const r = c.getBoundingClientRect();
      const x = this.crossCanvas.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (x < 0) return;
      if (x === this.currentBox) this.openBox(x);
      else {
        this.currentBox = x;
        this.crossCentredFor = '';
        this.render();
      }
    };
    // Keep the current box centred when zoomed in.
    const key = `${b}:${this.crossZoom}`;
    const rect = this.crossCanvas.boxRect(b);
    requestAnimationFrame(() => {
      if (this.crossCentredFor === key && scroller.dataset.kept) return;
      scroller.scrollLeft = rect.x + rect.s / 2 - scroller.clientWidth / 2;
      scroller.scrollTop = rect.y + rect.s / 2 - scroller.clientHeight / 2;
      this.crossCentredFor = key;
    });
  }

  private setZoom(z: number) {
    this.crossZoom = Math.max(1, Math.min(3, z));
    this.crossCentredFor = '';
    this.render();
  }

  openBox(b: number) {
    if (b !== this.currentBox) {
      this.selected = -1;
      this.checkSymbol = -1;
    }
    this.currentBox = b;
    if (this.compassBox === b) this.compassBox = -1;
    this.setView('box');
  }

  moveBox(dr: number, dc: number) {
    const r = ((this.currentBox / BOX) | 0) + dr;
    const c = (this.currentBox % BOX) + dc;
    if (r < 0 || r >= BOX || c < 0 || c >= BOX) return;
    this.currentBox = r * BOX + c;
    this.selected = -1;
    this.checkSymbol = -1;
    if (this.compassBox === this.currentBox) this.compassBox = -1;
    this.render();
  }

  private renderBox() {
    const root = $('boxView');
    const g = this.game;
    const b = this.currentBox;
    const br = (b / BOX) | 0;
    const bc = b % BOX;
    const origin = boxOrigin(b);
    const r0 = rowOf(origin);
    const c0 = colOf(origin);

    // Navigation row.
    const nav = (label: string, dr: number, dc: number, glyph: string) => {
      const btn = h('button', { class: 'nav', ariaLabel: label, textContent: glyph });
      const r = br + dr;
      const c = bc + dc;
      btn.disabled = r < 0 || r >= BOX || c < 0 || c >= BOX;
      btn.onclick = () => this.moveBox(dr, dc);
      return btn;
    };
    const filled = g.boxFilled(b);
    const title = h('div', { class: 'boxTitle', title: `${boxLabel(b)}: ${boxPlace(b)}` },
      boxLocator(b, (x) => g.boxFilled(x) === N, this.compassBox),
      h('b', { textContent: boxLabel(b) }),
      h('span', { class: 'mini pbar' }, h('i')),
      h('small', { textContent: `${filled}/36` }),
    );
    (title.querySelector('.pbar i') as HTMLElement).style.width = `${(100 * filled) / N}%`;
    title.ariaLabel = `${boxLabel(b)}, ${boxPlace(b)}, ${filled} of 36 filled`;
    const navRow = h('div', { class: 'navRow' },
      nav('Box to the left', 0, -1, '◀'), nav('Box above', -1, 0, '▲'), title, nav('Box below', 1, 0, '▼'), nav('Box to the right', 0, 1, '▶'),
    );

    // How many sure moves the box has, without saying where; with none, a box that has one.
    const sure = g.movesIn(b);
    const pointer = g.pointerBox(b);
    const statusText = boxStatusText(sure, N - filled, pointer >= 0 ? boxLabel(pointer) : null);
    let status: HTMLElement;
    if (statusText && pointer >= 0) {
      // With no sure move here, the whole line is the way to a box that has one.
      status = h('button', { class: 'boxStatus go' }, h('span', { textContent: statusText }), h('b', { textContent: 'Go ›' }));
      status.ariaLabel = `${statusText} Go to ${boxLabel(pointer)}.`;
      status.onclick = () => this.openBox(pointer);
    } else {
      status = h('div', { class: 'boxStatus' + (sure ? ' some' : ''), role: 'status' }, h('span', { textContent: statusText }));
    }

    // Banners for active tools.
    const banners = h('div', { class: 'banners' });
    if (this.compassBox >= 0) {
      const tb = this.compassBox;
      const dy = ((tb / BOX) | 0) - br;
      const dx = (tb % BOX) - bc;
      const arrow = h('span', { class: 'arrow', textContent: '➜' });
      arrow.style.transform = `rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`;
      const n = g.movesIn(tb);
      const waits = n === 1 ? 'A move waits' : `${n} moves wait`;
      if (tb === b) {
        arrow.textContent = '●';
        banners.append(this.banner('compass', [arrow, `${waits} in this box`], () => (this.compassBox = -1)));
      } else {
        const go = h('button', { class: 'small', textContent: 'Go' });
        go.onclick = () => this.openBox(tb);
        const text = `${waits} in ${boxLabel(tb)}, ${boxDirection(b, tb)}`;
        banners.append(this.banner('compass', [arrow, text], () => (this.compassBox = -1), go));
      }
    }
    if (this.spotSymbol >= 0)
      banners.append(this.banner('spot', [symbolEl(this.spotSymbol, 'sym inline'), `Spotlight: ${symbolName(this.spotSymbol)}`], () => {
        this.spotSymbol = -1;
        this.spotMask = null;
      }));
    if (this.checkSymbol >= 0)
      banners.append(this.banner('check', [symbolEl(this.checkSymbol, 'sym inline'), `Where ${symbolName(this.checkSymbol)} can go in this box`], () => {
        this.checkSymbol = -1;
      }));
    if (this.filterColour >= 0) {
      const chip = colourSwatch(this.filterColour, 'swatch inline');
      banners.append(this.banner('filter', [chip, `Showing ${COLOUR_NAMES[this.filterColour]} only`], () => (this.filterColour = -1)));
    }

    // Board with margins.
    const board = h('div', { class: 'boxBoard' });
    board.append(h('div', { class: 'corner' }));
    // The selected cell's row and column margins are outlined to match the large strip below.
    const selRow = this.selected >= 0 ? rowOf(this.selected) : -1;
    const selCol = this.selected >= 0 ? colOf(this.selected) : -1;
    for (let k = 0; k < BOX; k++) {
      const used = g.usedOutsideBox(N + c0 + k, b);
      const cls = 'colMargin' + (c0 + k === selCol ? ' hot' : '');
      board.append(this.marginMatrix(used, `Board column ${c0 + k + 1} uses elsewhere`, cls));
    }
    const spot = this.spotlightMask();
    const check = this.checkSymbol >= 0 ? g.boxCheck(b, this.checkSymbol) : null;
    const crossed = new Set(check?.crossed);
    const open = new Set(check?.open);
    for (let rr = 0; rr < BOX; rr++) {
      const used = g.usedOutsideBox(r0 + rr, b);
      const cls = 'rowMargin' + (r0 + rr === selRow ? ' hot' : '');
      board.append(this.marginMatrix(used, `Board row ${r0 + rr + 1} uses elsewhere`, cls));
      for (let cc = 0; cc < BOX; cc++) {
        const i = cellAt(r0 + rr, c0 + cc);
        const v = g.board[i];
        const cell = h('button', { class: 'cell' });
        if (g.isGiven[i]) cell.classList.add('given');
        if (i === this.selected) cell.classList.add('sel');
        if (spot) cell.classList.add(spot[i] ? 'spotOn' : 'spotOff');
        if (crossed.has(i)) cell.classList.add('crossed');
        if (open.has(i)) cell.classList.add('open');
        if (v >= 0) {
          const hide = this.filterColour >= 0 && colourOf(v) !== this.filterColour;
          if (!hide) cell.append(symbolEl(v));
          cell.ariaLabel = `${symbolName(v)}${g.isGiven[i] ? ', given' : ''}`;
        } else {
          cell.ariaLabel = `Empty cell, board row ${rowOf(i) + 1}, board column ${colOf(i) + 1}`;
          if (check) cell.ariaLabel += crossed.has(i) ? ', crossed off' : ', still possible';
          if (this.bounce?.cell === i) {
            cell.classList.add('bounce');
            cell.append(symbolEl(this.bounce.symbol));
          }
        }
        if (this.flashBox === b) cell.classList.add('flash');
        cell.onclick = () => this.tapCell(i);
        board.append(cell);
      }
    }
    this.bindSwipe(board);

    // Tools.
    const tools = h('div', { class: 'tools' });
    for (const t of TOOLS) {
      const cost = config.tools.cost[t.id];
      const active =
        (t.id === 'spotlight' && (this.spotSymbol >= 0 || this.mode === 'spotlight')) ||
        (t.id === 'colourFilter' && (this.filterColour >= 0 || this.mode === 'filter')) ||
        (t.id === 'compass' && this.compassBox >= 0);
      const btn = h('button', { class: 'tool' + (active ? ' on' : ''), title: t.help },
        h('span', { textContent: t.name }),
        h('small', { textContent: '●'.repeat(cost) }),
      );
      btn.ariaLabel = `${t.name}, costs ${cost} charge${cost === 1 ? '' : 's'}. ${t.help}`;
      if (!active && !g.canAfford(t.id)) btn.classList.add('poor');
      btn.onclick = () => this.useTool(t.id);
      tools.append(btn);
    }

    // One hint line. With a cell selected it starts with what that cell could be, so the
    // possibilities stay in view while picking; the panel below the picker says more.
    const help = this.selected >= 0 ? g.cellHelp(this.selected) : null;
    const ps = this.pickerNow(help);
    const hint = this.mode === 'place' && help ? this.couldLine(help, ps.hint) : h('p', { class: 'hint', textContent: ps.hint });

    root.replaceChildren(navRow, status, banners, board, tools, hint, this.picker(ps), this.cellNeeds(help, sure, pointer));
    this.flashBox = -1;
  }

  private banner(kind: string, content: (Node | string)[], clear: () => void, extra?: HTMLElement) {
    const x = h('button', { class: 'small close', textContent: '×', ariaLabel: 'Turn off' });
    x.onclick = () => {
      clear();
      this.render();
    };
    return h('div', { class: `banner ${kind}` }, h('span', { class: 'bcontent' }, ...content), extra ?? null, x);
  }

  private marginMatrix(used: Set<number>, label: string, cls: string) {
    const el = h('div', { class: `margin ${cls}`, title: label });
    el.ariaLabel = `${label}: ${used.size} symbols`;
    el.setAttribute('role', 'img');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 600 600');
    for (let colour = 0; colour < BOX; colour++) {
      const g = document.createElementNS(NS, 'g');
      if (this.pickColour >= 0 && colour !== this.pickColour) g.setAttribute('opacity', '0.22');
      for (let shape = 0; shape < BOX; shape++) {
        const s = symbolOf(colour, shape);
        if (used.has(s)) {
          const u = document.createElementNS(NS, 'use');
          u.setAttribute('href', `#shape${shape}`);
          u.setAttribute('x', String(shape * 100 + 4));
          u.setAttribute('y', String(colour * 100 + 4));
          u.setAttribute('width', '92');
          u.setAttribute('height', '92');
          u.setAttribute('fill', COLOURS[colour]);
          g.append(u);
        } else {
          const d = document.createElementNS(NS, 'circle');
          d.setAttribute('cx', String(shape * 100 + 50));
          d.setAttribute('cy', String(colour * 100 + 50));
          d.setAttribute('r', '9');
          d.setAttribute('class', 'gap');
          g.append(d);
        }
      }
      svg.append(g);
    }
    el.append(svg);
    return el;
  }

  private goButton(b: number) {
    const go = h('button', { class: 'small', textContent: 'Go' });
    go.ariaLabel = `Go to ${boxLabel(b)}`;
    go.onclick = () => this.openBox(b);
    return go;
  }

  /**
   * Help for the selected empty cell, below the picker. First what the cell itself could
   * hold (on its board row's list and its board column's list, and not yet in the box) and
   * whether it is solvable now; then, at a readable size, everything its full board row and
   * board column still need, with the cell's possibilities marked. The margin matrices stay
   * as the overview; this is the close-up for the lines that matter.
   */
  private couldLine(help: CellHelp, instruction: string) {
    const line = h('p', { class: 'hint could' }, h('span', { textContent: 'Could be' }));
    for (const s of help.candidates) {
      const el = symbolEl(s, 'sym');
      if (this.pickColour >= 0 && colourOf(s) !== this.pickColour) el.classList.add('fade');
      line.append(el);
    }
    line.append(h('small', { class: help.kind, textContent: cellShortText(help) }), h('span', { class: 'instr', textContent: instruction }));
    return line;
  }

  private cellNeeds(help: CellHelp | null, boxMoves: number, pointer: number) {
    const wrap = h('div', { class: 'needs' });
    const i = this.selected;
    if (i < 0 || !help) return wrap;
    const cands = new Set(help.candidates);
    const fade = (el: Element, s: number) => {
      if (this.pickColour >= 0 && colourOf(s) !== this.pickColour) el.classList.add('fade');
    };

    const could = h('div', { class: 'candSyms' });
    for (const s of help.candidates) {
      const el = symbolEl(s, 'sym');
      fade(el, s);
      could.append(el);
    }
    const text = cellHelpText(help, boxMoves, pointer >= 0 ? boxLabel(pointer) : null);
    const sayGo = help.kind === 'open' && !boxMoves && pointer >= 0;
    const cell = h('div', { class: `need cellCould ${help.kind}`, role: 'group' },
      h('div', { class: 'needHead' }, h('b', { textContent: 'This cell could be' }), h('small', { textContent: String(cands.size) })),
      could,
      h('p', { class: 'cellSay' }, h('span', { textContent: text }), sayGo ? this.goButton(pointer) : null),
    );
    cell.ariaLabel = `This cell could be ${help.candidates.map(symbolName).join(', ')}. ${text}`;

    const line = (u: number, name: string) => {
      const missing = missingInUnit(this.game.board, u);
      const syms = h('div', { class: 'needSyms' });
      for (const s of missing) {
        const el = symbolEl(s, 'sym' + (cands.has(s) ? ' cand' : ''));
        fade(el, s);
        syms.append(el);
      }
      const box = h('div', { class: 'need', role: 'group' },
        h('div', { class: 'needHead' }, h('b', { textContent: name }), h('small', { textContent: String(missing.length) })),
        h('div', { class: 'needSub', textContent: 'all 36 cells need' }),
        syms,
      );
      box.ariaLabel = `${name}, all 36 cells, still needs ${missing.length}: ${missing.map(symbolName).join(', ')}`;
      return box;
    };
    wrap.append(
      cell,
      h('div', { class: 'needLines' },
        line(rowOf(i), `Board row ${rowOf(i) + 1}`),
        line(N + colOf(i), `Board column ${colOf(i) + 1}`),
      ),
      h('p', { class: 'needKey' }, 'Ringed: on both lists and not yet in this box.'),
    );
    return wrap;
  }

  private pickerNow(help: CellHelp | null = this.selected >= 0 ? this.game.cellHelp(this.selected) : null): PickerState {
    const b = this.currentBox;
    const could = help ? new Set(help.candidates) : null;
    return pickerState({
      mode: this.mode,
      selected: this.selected,
      pickColour: this.pickColour,
      boxHas: (s) => this.game.boxHas(b, s),
      checkSymbol: this.checkSymbol,
      cellCould: could ? (s) => could.has(s) : undefined,
    });
  }

  private picker(ps: PickerState) {
    const wrap = h('div', { class: 'picker' });
    const colours = h('div', { class: 'pickRow colours', role: 'group' });
    colours.ariaLabel = 'Colour';
    for (let c = 0; c < BOX; c++) {
      const btn = h('button', { class: 'pick colourPick' + (c === this.pickColour ? ' on' : '') });
      btn.append(colourSwatch(c), h('span', { class: 'cname', textContent: COLOUR_NAMES[c] }));
      btn.ariaLabel = COLOUR_NAMES[c];
      if (ps.dimColours[c]) {
        btn.classList.add('dim');
        btn.ariaLabel += ', none fits this cell';
      }
      btn.onclick = () => this.pickColourTap(c);
      colours.append(btn);
    }
    const shapes = h('div', { class: 'pickRow shapes', role: 'group' });
    shapes.ariaLabel = 'Shape';
    for (let s = 0; s < BOX; s++) {
      const look = ps.shapes[s];
      const checking = this.pickColour >= 0 && this.checkSymbol === symbolOf(this.pickColour, s);
      const btn = h('button', { class: `pick ${look}` + (checking ? ' on' : '') }, symbolSvg(s, this.pickColour, 'sym'));
      btn.ariaLabel = this.pickColour >= 0 ? `${COLOUR_NAMES[this.pickColour]} ${SHAPE_NAMES[s]}` : SHAPE_NAMES[s];
      if (look === 'have') btn.ariaLabel += ', already in this box';
      else if (look === 'out') btn.ariaLabel += ', its board row or column already has it';
      else if (look === 'need') btn.ariaLabel += ps.shapeAction === 'check' ? ', missing: tap to check where it can go' : ', missing from this box';
      btn.disabled = !ps.shapesEnabled || look === 'have' || look === 'out';
      btn.onclick = () => this.pickShapeTap(s);
      shapes.append(btn);
    }
    wrap.append(colours, shapes);
    return wrap;
  }

  // ---------- input ----------

  private bindSwipe(el: HTMLElement) {
    let sx = 0;
    let sy = 0;
    let swiped = false;
    el.addEventListener('pointerdown', (e) => {
      sx = e.clientX;
      sy = e.clientY;
      swiped = false;
    });
    el.addEventListener('pointerup', (e) => {
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return;
      swiped = true;
      // Swipe left to reach the box on the right, as when paging.
      if (Math.abs(dx) > Math.abs(dy)) this.moveBox(0, dx < 0 ? 1 : -1);
      else this.moveBox(dy < 0 ? 1 : -1, 0);
    });
    el.addEventListener('click', (e) => {
      if (swiped) {
        e.stopPropagation();
        e.preventDefault();
        swiped = false;
      }
    }, true);
  }

  private tapCell(i: number) {
    if (this.game.board[i] >= 0) {
      this.selected = -1;
    } else {
      this.selected = this.selected === i ? -1 : i;
    }
    this.render();
  }

  private pickColourTap(c: number) {
    if (this.mode === 'filter') {
      if (this.game.spend('colourFilter')) {
        this.filterColour = c;
        this.mode = 'place';
        this.save();
      }
      this.render();
      return;
    }
    this.pickColour = this.pickColour === c ? -1 : c;
    // A check belongs to its colour: a different colour starts a fresh question.
    if (this.checkSymbol >= 0 && colourOf(this.checkSymbol) !== this.pickColour) this.checkSymbol = -1;
    this.render();
  }

  private pickShapeTap(shape: number) {
    if (this.pickColour < 0) return;
    const s = symbolOf(this.pickColour, shape);
    if (this.mode === 'spotlight') {
      if (this.game.spend('spotlight')) {
        this.spotSymbol = s;
        this.spotMask = null;
        this.save();
      }
      this.mode = 'place';
      this.pickColour = -1;
      this.render();
      return;
    }
    const action = this.pickerNow().shapeAction;
    if (action === 'check') {
      // Free: it only reads the board. Tapping the same shape again clears it.
      this.checkSymbol = this.checkSymbol === s ? -1 : s;
      this.render();
      return;
    }
    if (action !== 'place' || this.selected < 0) {
      this.toast('Tap an empty cell first.');
      return;
    }
    const cell = this.selected;
    const res = this.game.place(cell, s);
    this.afterPlace(cell, s, res);
  }

  private afterPlace(cell: number, s: number, res: PlaceResult) {
    if (!res.ok) {
      if (res.reason === 'wrong') {
        this.bounce = { cell, symbol: s };
        this.save();
        this.render();
        setTimeout(() => {
          this.bounce = null;
          this.render();
        }, 520);
      }
      return;
    }
    // The move is done: clear the whole pick so the picker matches the hint.
    this.selected = -1;
    this.pickColour = -1;
    this.spotMask = null;
    this.checkSymbol = -1;
    if (this.compassBox === boxOf(cell)) this.compassBox = -1;
    if (res.completions.some((c) => c.kind === 'box')) this.flashBox = boxOf(cell);
    this.save();
    this.render();

    if (res.chargesEarned) this.toast(`+${res.chargesEarned} charge${res.chargesEarned > 1 ? 's' : ''}`, 'charge');
    if (res.completions.length) {
      const names = res.completions.map((c) =>
        c.kind === 'box' ? boxLabel(c.index) : `${c.kind === 'row' ? 'Row' : 'Column'} ${c.index + 1}`,
      );
      if (res.completions.length > 1) this.celebrate(`Combo ×${res.completions.length}`, names.join(' + '), s, 2);
      else this.celebrate(`${names[0]} complete`, '', s, 1);
    } else {
      const won = rewardText(res.rewards, boxLabel);
      if (won) this.toast(won, 'win', s);
    }
    if (res.collected !== null) this.toast(`Collected: all 36 ${symbolName(res.collected)}s`, 'collect', res.collected);
    if (res.solved) this.celebrate('Puzzle solved', `Seed ${this.game.seed}`, s, 3);
  }

  private useTool(t: ToolId) {
    const g = this.game;
    switch (t) {
      case 'spotlight': {
        if (this.spotSymbol >= 0 || this.mode === 'spotlight') {
          this.spotSymbol = -1;
          this.spotMask = null;
          this.mode = 'place';
          break;
        }
        if (!g.canAfford(t)) return this.toastPoor(t);
        this.mode = 'spotlight';
        this.pickColour = -1;
        this.checkSymbol = -1;
        break;
      }
      case 'colourFilter': {
        if (this.filterColour >= 0 || this.mode === 'filter') {
          this.filterColour = -1;
          this.mode = 'place';
          break;
        }
        if (!g.canAfford(t)) return this.toastPoor(t);
        this.mode = 'filter';
        break;
      }
      case 'compass': {
        if (this.compassBox >= 0) {
          this.compassBox = -1;
          break;
        }
        const target = g.compass(this.currentBox);
        if (target < 0) return this.toast('No simple move left to point at.');
        if (!g.spend('compass')) return this.toastPoor(t);
        this.compassBox = target;
        break;
      }
    }
    this.save();
    this.render();
  }

  private toastPoor(t: ToolId) {
    const cost = config.tools.cost[t];
    this.toast(`Needs ${cost} charge${cost > 1 ? 's' : ''}. Correct placements fill the meter.`);
  }

  // ---------- feedback ----------

  toast(text: string, kind = '', symbol = -1) {
    const el = h('div', { class: `toast ${kind}` });
    if (symbol >= 0) el.append(symbolEl(symbol, 'sym inline'));
    el.append(text);
    $('toasts').append(el);
    setTimeout(() => el.classList.add('out'), 1800);
    setTimeout(() => el.remove(), 2200);
  }

  celebrate(title: string, sub: string, symbol: number, level: number) {
    const layer = $('celebrate');
    const el = h('div', { class: `party level${level}` }, h('div', { class: 'ptitle', textContent: title }));
    if (sub) el.append(h('div', { class: 'psub', textContent: sub }));
    const count = 8 + level * 8;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const dist = 90 + level * 40 + (k % 3) * 20;
      const s = level >= 2 ? (symbol + k * 7) % N : symbol;
      const p = symbolEl(s, 'sym confetti');
      p.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(a) * dist}px`);
      p.style.animationDelay = `${(k % 4) * 30}ms`;
      el.append(p);
    }
    layer.append(el);
    setTimeout(() => el.remove(), 1400 + level * 400);
  }
}

function stat(value: string, label: string) {
  return h('div', { class: 'stat' }, h('b', { textContent: value }), h('small', { textContent: label }));
}

/** Hidden SVG defs so margin matrices can <use> the shapes cheaply. */
export function installShapeDefs(paths: string[]) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  const defs = document.createElementNS(NS, 'defs');
  paths.forEach((d, k) => {
    const sym = document.createElementNS(NS, 'symbol');
    sym.id = `shape${k}`;
    sym.setAttribute('viewBox', '0 0 100 100');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    sym.append(p);
    defs.append(sym);
  });
  svg.append(defs);
  document.body.prepend(svg);
}

