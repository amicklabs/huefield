// The app shell: header, the three views, tools, picker, celebrations and saving.

import { config } from '../config';
import { BOX, CELLS, N, boxOf, boxOrigin, cellAt, colourOf, missingInUnit, rowOf, colOf, shapeOf, symbolOf } from '../core/grid';
import type { Puzzle } from '../core/generator';
import { generateInWorker, randomSeed } from '../generate';
import { Game, streakPips, type CellHelp, type PlaceResult, type SaveData } from '../game/state';
import { helpFor, loadSettings, saveSettings, type Help, type Settings } from '../settings';
import { BoardCanvas } from './boardCanvas';
import { boxDirection, boxLabel, boxLocator, boxPlace } from './boxNames';
import { boxStatusText, cellHelpText, cellShortText } from './cellHelp';
import { crossHighlight } from './crossHighlight';
import { MARGIN_VIEW, marginLayout } from './marginLayout';
import { pickDim, pickLit } from './pickHighlight';
import { boardPickerState, boxPickerInput, pickerState, type PickerState } from './pickerState';
import { rewardText } from './rewardText';
import { COLOURS, COLOUR_NAMES, SHAPE_NAMES, colourSwatch, symbolEl, symbolName, symbolSvg } from './symbols';

type View = 'map' | 'cross' | 'box';

const SAVE_KEY = 'huefield:v1';
const VIEW_KEY = 'huefield:view';

const COMPASS_HELP = 'Point to the nearest box with a move you can find by scanning, marked on the map or not';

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

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * A map of the board with one full line marked, so "Row 7" reads as a line across the whole
 * board rather than a row of the box. Grey squares are the 36 boxes; the thin white bar sits
 * at the line's exact place among the 36, so both its band and its place in the band show.
 */
const ICON_GAP = 1;
const ICON_SIZE = N + (BOX - 1) * ICON_GAP;
function lineIcon(kind: 'row' | 'column', index: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${ICON_SIZE} ${ICON_SIZE}`);
  svg.setAttribute('class', 'lineIcon');
  svg.setAttribute('aria-hidden', 'true');
  const rect = (x: number, y: number, w: number, hgt: number, cls: string) => {
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', String(x));
    r.setAttribute('y', String(y));
    r.setAttribute('width', String(w));
    r.setAttribute('height', String(hgt));
    r.setAttribute('class', cls);
    return r;
  };
  const step = BOX + ICON_GAP;
  for (let by = 0; by < BOX; by++) {
    for (let bx = 0; bx < BOX; bx++) svg.append(rect(bx * step, by * step, BOX, BOX, 'box'));
  }
  const at = Math.floor(index / BOX) * step + (index % BOX);
  svg.append(kind === 'row' ? rect(0, at, ICON_SIZE, 1, 'line') : rect(at, 0, 1, ICON_SIZE, 'line'));
  return svg;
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
  settings: Settings = loadSettings(storage());
  view: View = 'map';
  currentBox = 0;
  selected = -1;
  pickColour = -1;
  /**
   * Shape picked with no colour, or -1. It narrows the Box view margins to that shape's six
   * colours and, on the Map and Cross boards, dims every other shape. Picking a colour clears
   * it, and the shapes go back to placing and checking.
   */
  pickShape = -1;
  /**
   * Colour and shape picked together with no cell selected, or -1: the symbol being checked.
   * All three views share it. The close-up shows it large in the margins (and in cheater mode
   * greys the cells where it can't go); the Map and Cross boards dim everything but its copies.
   */
  checkSymbol = -1;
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
    this.pickShape = -1;
    this.checkSymbol = -1;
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

  /** What the current settings show. */
  get help(): Help {
    return helpFor(this.settings);
  }

  /** Change settings, save them and redraw. */
  setSettings(change: Partial<Settings>) {
    this.settings = { ...this.settings, ...change };
    saveSettings(storage(), this.settings);
    if (!this.help.boxCheck) this.checkSymbol = -1;
    if (!this.help.compass) this.compassBox = -1;
    this.syncSettingsForm();
    this.render();
  }

  private syncSettingsForm() {
    document.querySelectorAll<HTMLInputElement>('#settings input[data-setting]').forEach((input) => {
      input.checked = this.settings[input.dataset.setting as keyof Settings];
    });
  }

  // ---------- chrome ----------

  private bindChrome() {
    document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.addEventListener('click', () => this.setView(b.dataset.view as View)),
    );
    $('menuBtn').addEventListener('click', () => this.openSettings());
    const settings = $<HTMLDialogElement>('settings');
    settings.querySelectorAll<HTMLInputElement>('input[data-setting]').forEach((input) =>
      input.addEventListener('change', () => this.setSettings({ [input.dataset.setting as keyof Settings]: input.checked })),
    );
    $('newPuzzleBtn').addEventListener('click', () => {
      settings.close();
      this.openNewGame();
    });
    $('statsBtn').addEventListener('click', () => {
      settings.close();
      this.openStats();
    });
    const stats = $<HTMLDialogElement>('stats');
    stats.addEventListener('click', (e) => {
      if (e.target === stats) stats.close();
    });
    // Tapping the backdrop closes the sheet.
    settings.addEventListener('click', (e) => {
      if (e.target === settings) settings.close();
    });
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

  private openSettings() {
    this.syncSettingsForm();
    $<HTMLDialogElement>('settings').showModal();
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
    this.save();
    this.render();
  }

  private onKey(e: KeyboardEvent) {
    if (['newGame', 'settings', 'stats'].some((id) => $<HTMLDialogElement>(id).open)) return;
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
    };
    if (this.view === 'box' && dirs[e.key]) {
      e.preventDefault();
      this.moveBox(...dirs[e.key]);
    } else if (e.key === 'Escape') {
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
    // The streak is a quiet counter: a few pips that fill and stay full, emptied by a bounce.
    const on = streakPips(g.streak);
    const pips = $('streak');
    pips.replaceChildren(...Array.from({ length: config.streak.pips }, (_, k) => h('i', { class: k < on ? 'on' : '' })));
    pips.setAttribute('aria-label', `Streak ${g.streak}`);
    pips.title = `Streak ${g.streak}`;
  }

  private viewWidth(el: HTMLElement) {
    return Math.min(el.clientWidth || window.innerWidth, 560);
  }

  /** The board's pick, as the Map and Cross views dim for it. */
  private boardPick() {
    return { colour: this.pickColour, shape: this.pickShape, symbol: this.checkSymbol };
  }

  /** The hint line (if any) and the picker, docked at the bottom above the tabs in every view. */
  private renderDock(ps: PickerState, hint: HTMLElement | null) {
    $('dock').replaceChildren(...(hint ? [hint] : []), this.picker(ps));
  }

  /** Room for a square board in a view: the narrower of its width and the height left over. */
  private boardRoom(el: HTMLElement, height: number) {
    const width = this.viewWidth(el);
    return height > 0 ? Math.min(width, height) : width;
  }

  /**
   * The Map is only the board: the box you're on in the light board colour and the rest grey, the Compass target in cheater mode,
   * and the pick's dimming. The counts, the collection and the rest live on the Stats screen.
   */
  private renderMap() {
    const root = $('mapView');
    const g = this.game;
    const wrap = h('div', { class: 'mapWrap' });
    root.replaceChildren(wrap);
    this.mapCanvas.layout(this.boardRoom(wrap, root.clientHeight), { gap: 4, margin: 7 });
    this.mapCanvas.draw(g, {
      showBox: () => true,
      currentBox: this.currentBox,
      ready: null,
      compassBox: this.compassBox,
      doneMarks: false,
      dim: pickDim(g.board, this.boardPick()),
      lit: pickLit(g.board, this.boardPick()),
      greyOthers: true,
    });
    wrap.append(this.mapCanvas.canvas);
    this.mapCanvas.canvas.onclick = (e) => {
      const r = this.mapCanvas.canvas.getBoundingClientRect();
      const b = this.mapCanvas.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (b >= 0) this.openBox(b, true);
    };
    this.mapCanvas.canvas.setAttribute('role', 'img');
    this.mapCanvas.canvas.setAttribute('aria-label', 'World map of 36 boxes. Tap a box to open it.');
    const ps = boardPickerState(this.pickColour, this.pickShape, this.checkSymbol);
    this.renderDock(ps, this.help.hints ? h('p', { class: 'hint', textContent: ps.hint }) : null);
  }

  /** What used to sit under the Map: the key, the counts, the collection and the puzzle line. */
  private openStats() {
    const g = this.game;
    const boxesDone = Array.from({ length: N }, (_, b) => g.boxFilled(b) === N).filter(Boolean).length;
    const lines = g.completedLines();
    const linesDone = lines.rows.filter(Boolean).length + lines.cols.filter(Boolean).length;
    const moves = g.singles().length;
    $('statsBody').replaceChildren(
      ...(this.help.compass ? [h('div', { class: 'legend' }, h('span', { class: 'key compass' }, 'Compass'))] : []),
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
    $<HTMLDialogElement>('stats').showModal();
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
    const g = this.game;
    const b = this.currentBox;
    const band = (b / BOX) | 0;
    const stack = b % BOX;
    const scroller = h('div', { class: 'crossScroll' });
    const zoomOut = h('button', { class: 'small', textContent: '−', ariaLabel: 'Zoom out', disabled: this.crossZoom <= 1 });
    const zoomIn = h('button', { class: 'small', textContent: '+', ariaLabel: 'Zoom in', disabled: this.crossZoom >= 3 });
    const open = h('button', { class: 'small primary', textContent: `Open ${boxLabel(b)}` });
    zoomOut.onclick = () => this.setZoom(this.crossZoom - 1);
    zoomIn.onclick = () => this.setZoom(this.crossZoom + 1);
    open.onclick = () => this.openBox(b, true);
    const showBox = (x: number) => ((x / BOX) | 0) === band || x % BOX === stack;
    // A symbol picked (or checked in the close-up) dims everything but its copies in the band
    // and stack, and the checked box stays bright. In cheater mode only the box's cells where
    // it could still go stay bright. A colour or a shape on its own dims everything else.
    const check = this.checkSymbol;
    let keep: (i: number) => boolean = () => false;
    if (check >= 0) {
      const ruled = new Set(this.help.boxShade ? crossHighlight(g.board, b, check).ruledOut : []);
      const shade = this.help.boxShade;
      keep = (i) => boxOf(i) === b && (!shade || (g.board[i] < 0 && !ruled.has(i)));
    }
    const dim = pickDim(g.board, this.boardPick(), showBox, keep);
    const notes: string[] = [];
    if (this.help.hints)
      notes.push('The box with its 6 rows and 6 columns: the 11 boxes that constrain it. Tap a box to centre on it, tap it again to open it. Zoom with the buttons and drag to pan.');
    root.replaceChildren(
      h('div', { class: 'crossBar' }, zoomOut, h('span', { class: 'zoom', textContent: `${this.crossZoom}×` }), zoomIn, open),
      scroller,
      ...notes.map((n) => h('p', { class: 'note' }, n)),
    );
    this.crossCanvas.layout(this.boardRoom(scroller, scroller.clientHeight), { gap: 4, margin: 7, zoom: this.crossZoom });
    this.crossCanvas.draw(g, {
      showBox,
      currentBox: b,
      ready: g.bestBoxes(),
      compassBox: this.compassBox,
      doneMarks: true,
      dim,
      lit: pickLit(g.board, this.boardPick(), showBox, keep),
    });
    scroller.append(this.crossCanvas.canvas);
    const c = this.crossCanvas.canvas;
    c.onclick = (e) => {
      const r = c.getBoundingClientRect();
      const x = this.crossCanvas.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (x < 0) return;
      if (x === this.currentBox) this.openBox(x, true);
      else {
        // The pick carries over to the new centre, as it does between views.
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
    const ps = boardPickerState(this.pickColour, this.pickShape, this.checkSymbol);
    this.renderDock(ps, this.help.hints ? h('p', { class: 'hint', textContent: ps.hint }) : null);
  }

  private setZoom(z: number) {
    this.crossZoom = Math.max(1, Math.min(3, z));
    this.crossCentredFor = '';
    this.render();
  }

  /**
   * Open a box in the close-up. From the Map or Cross view (`keepPick`) the pick comes along,
   * so a symbol picked there is checked in the box; from inside the close-up a new box starts
   * without a check, as when moving between boxes.
   */
  openBox(b: number, keepPick = false) {
    if (b !== this.currentBox) {
      this.selected = -1;
      if (!keepPick) this.checkSymbol = -1;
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
    const help = this.help;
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
    let status: HTMLElement | null;
    if (!help.sureMoves) {
      status = null;
    } else if (statusText && pointer >= 0) {
      // With no sure move here, the whole line is the way to a box that has one.
      status = h('button', { class: 'boxStatus go' }, h('span', { textContent: statusText }), h('b', { textContent: 'Go ›' }));
      status.ariaLabel = `${statusText} Go to ${boxLabel(pointer)}.`;
      status.onclick = () => this.openBox(pointer);
    } else {
      status = h('div', { class: 'boxStatus' + (sure ? ' some' : ''), role: 'status' }, h('span', { textContent: statusText }));
    }
    // Cheater mode: the Compass sits at the end of the sure-moves line, the other help that
    // points the way.
    const compass = help.compass ? this.compassButton() : null;
    const statusRow = status || compass ? h('div', { class: 'statusRow' }, status, compass) : null;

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
        banners.append(this.banner('compass', [arrow, help.hints ? `${waits} in this box` : 'Here'], () => (this.compassBox = -1)));
      } else {
        const go = h('button', { class: 'small', textContent: 'Go' });
        go.onclick = () => this.openBox(tb);
        go.ariaLabel = `Go to ${boxLabel(tb)}`;
        const text = help.hints ? `${waits} in ${boxLabel(tb)}, ${boxDirection(b, tb)}` : boxLabel(tb);
        banners.append(this.banner('compass', [arrow, text], () => (this.compassBox = -1), go));
      }
    }
    // Quiet by default: without hints the greyed cells and the selected shape say it all.
    if (this.checkSymbol >= 0 && help.hints)
      banners.append(this.banner('check', [symbolEl(this.checkSymbol, 'sym inline'), help.hints ? (help.boxShade ? `Where ${symbolName(this.checkSymbol)} can go in this box` : `Checking ${symbolName(this.checkSymbol)}`) : ''], () => {
        this.checkSymbol = -1;
      }));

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
    const check = this.checkSymbol >= 0 && this.selected < 0 && help.boxShade ? g.boxCheck(b, this.checkSymbol) : null;
    const ruledOut = new Set(check?.crossed);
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
        if (ruledOut.has(i)) cell.classList.add('ruledOut');
        if (v >= 0) {
          cell.append(symbolEl(v));
          cell.ariaLabel = `${symbolName(v)}${g.isGiven[i] ? ', given' : ''}`;
        } else {
          cell.ariaLabel = `Empty cell, board row ${rowOf(i) + 1}, board column ${colOf(i) + 1}`;
          if (check) cell.ariaLabel += ruledOut.has(i) ? `, ${symbolName(this.checkSymbol)} can't go here` : `, ${symbolName(this.checkSymbol)} could go here`;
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

    // One hint line. With a cell selected it starts with what that cell could be, so the
    // possibilities stay in view while picking; the panel below the picker says more.
    const cellHelp = this.selected >= 0 ? g.cellHelp(this.selected) : null;
    const ps = this.pickerNow(cellHelp);
    let hint: HTMLElement | null = null;
    if (cellHelp && help.cellCould) hint = this.couldLine(cellHelp, help.hints ? ps.hint : '');
    else if (help.hints) hint = h('p', { class: 'hint', textContent: ps.hint });

    // The whole top of the view (names, banners, margins and cells) takes swipes to move between boxes.
    const swipe = h('div', { class: 'swipeArea' }, navRow, statusRow, banners, board);
    this.bindSwipe(swipe);
    root.replaceChildren(swipe, this.cellNeeds(cellHelp, sure, pointer));
    this.renderDock(ps, hint);
    this.flashBox = -1;
  }

  /** The Compass toggle: a needle icon, ringed while it points somewhere. */
  private compassButton() {
    const on = this.compassBox >= 0;
    const btn = h('button', { class: 'compassBtn' + (on ? ' on' : ''), title: COMPASS_HELP });
    btn.ariaLabel = `Compass. ${COMPASS_HELP}`;
    btn.setAttribute('aria-pressed', String(on));
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M12 3.5 15 12h-6z" fill="#ff5fa2"/><path d="M12 20.5 9 12h6z" fill="currentColor"/>';
    btn.append(svg);
    btn.onclick = () => this.toggleCompass();
    return btn;
  }

  private banner(kind: string, content: (Node | string)[], clear: () => void, extra?: HTMLElement) {
    const x = h('button', { class: 'small close', textContent: '×', ariaLabel: 'Turn off' });
    x.onclick = () => {
      clear();
      this.render();
    };
    return h('div', { class: `banner ${kind}` }, h('span', { class: 'bcontent' }, ...content), extra ?? null, x);
  }

  /** The shape the margins narrow to: the one being checked, or the shape picked on its own. */
  private marginShape() {
    if (this.checkSymbol >= 0) return shapeOf(this.checkSymbol);
    return this.pickColour < 0 ? this.pickShape : -1;
  }

  private marginMatrix(used: Set<number>, label: string, cls: string) {
    const layout = marginLayout(used, this.pickColour, this.marginShape());
    const el = h('div', { class: `margin ${cls} m-${layout.mode}`, title: label });
    const shown = layout.slots.filter((x) => x.used).map((x) => symbolName(x.symbol));
    if (layout.mode === 'all') el.ariaLabel = `${label}: ${used.size} symbols`;
    else if (layout.mode === 'symbol')
      el.ariaLabel = `${label}: ${shown.length ? shown[0] : `not ${symbolName(symbolOf(this.pickColour, this.marginShape()))}`}`;
    else el.ariaLabel = `${label}: ${shown.length ? shown.join(', ') : 'none of these'}`;
    el.setAttribute('role', 'img');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${MARGIN_VIEW} ${MARGIN_VIEW}`);
    for (const slot of layout.slots) {
      if (slot.used) {
        // The same 4% inset as the 6x6 grid, so the shapes keep their spacing at every size.
        const pad = slot.size * 0.04;
        const u = document.createElementNS(NS, 'use');
        u.setAttribute('href', `#shape${shapeOf(slot.symbol)}`);
        u.setAttribute('x', String(slot.x + pad));
        u.setAttribute('y', String(slot.y + pad));
        u.setAttribute('width', String(slot.size - 2 * pad));
        u.setAttribute('height', String(slot.size - 2 * pad));
        u.setAttribute('fill', COLOURS[colourOf(slot.symbol)]);
        svg.append(u);
      } else {
        const d = document.createElementNS(NS, 'circle');
        d.setAttribute('cx', String(slot.x + slot.size / 2));
        d.setAttribute('cy', String(slot.y + slot.size / 2));
        d.setAttribute('r', String(slot.size * 0.09));
        d.setAttribute('class', 'gap');
        svg.append(d);
      }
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
    line.append(h('small', { class: help.kind, textContent: cellShortText(help) }));
    if (instruction) line.append(h('span', { class: 'instr', textContent: instruction }));
    return line;
  }

  private cellNeeds(help: CellHelp | null, boxMoves: number, pointer: number) {
    const wrap = h('div', { class: 'needs' });
    const i = this.selected;
    if (i < 0 || !help) return wrap;
    const show = this.help;
    // Without cheater mode nothing is ringed: the lists save scanning but give no answers.
    const cands = new Set(show.ringNeeds ? help.candidates : []);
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
      // Without hints the explanation goes; the way to a box with a sure move stays.
      show.hints || sayGo
        ? h('p', { class: 'cellSay' }, h('span', { textContent: show.hints ? text : boxLabel(pointer) }), sayGo ? this.goButton(pointer) : null)
        : null,
    );
    cell.ariaLabel = `This cell could be ${help.candidates.map(symbolName).join(', ')}. ${text}`;

    const line = (u: number, kind: 'row' | 'column', index: number) => {
      const name = `Board ${kind} ${index + 1}`;
      const missing = missingInUnit(this.game.board, u);
      const syms = h('div', { class: 'needSyms' }, lineIcon(kind, index));
      for (const s of missing) {
        const el = symbolEl(s, 'sym' + (cands.has(s) ? ' cand' : ''));
        fade(el, s);
        syms.append(el);
      }
      const box = h('div', { class: 'need', role: 'group' }, syms);
      box.ariaLabel = `${name}, ${missing.length} missing: ${missing.map(symbolName).join(', ')}`;
      return box;
    };
    wrap.append(
      show.cellCould ? cell : '',
      show.needLines
        ? h('div', { class: 'needLines' },
            line(rowOf(i), 'row', rowOf(i)),
            line(N + colOf(i), 'column', colOf(i)),
          )
        : '',
      show.ringNeeds && show.hints ? h('p', { class: 'needKey' }, 'Ringed: on both lists and not yet in this box.') : '',
    );
    return wrap;
  }

  private pickerNow(help: CellHelp | null = this.selected >= 0 ? this.game.cellHelp(this.selected) : null): PickerState {
    const b = this.currentBox;
    return pickerState(
      boxPickerInput(
        this.help,
        { selected: this.selected, pickColour: this.pickColour, checkSymbol: this.checkSymbol },
        (s) => this.game.boxHas(b, s),
        help?.candidates ?? null,
      ),
    );
  }

  private picker(ps: PickerState) {
    const wrap = h('div', { class: 'picker' });
    const colours = h('div', { class: 'pickRow colours', role: 'group' });
    colours.ariaLabel = 'Colour';
    for (let c = 0; c < BOX; c++) {
      const btn = h('button', { class: 'pick colourPick' + (c === this.pickColour ? ' on' : '') });
      btn.append(colourSwatch(c));
      if (this.help.colourNames) btn.append(h('span', { class: 'cname', textContent: COLOUR_NAMES[c] }));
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
      // With no colour picked, a shape narrows the margins to it (a lens, nothing more).
      const lens = this.pickColour < 0;
      const onBoard = this.view !== 'box';
      const checking = lens ? this.pickShape === s : this.pickColour >= 0 && this.checkSymbol === symbolOf(this.pickColour, s);
      // Lit shapes show in the picked colour and the rest stay grey. Only the icon changes;
      // the button keeps its look, apart from the ring on the shape being checked.
      const lit = this.pickColour >= 0 && (look === 'need' || look === 'plain');
      const btn = h('button', { class: 'pick shapePick' + (checking ? ' on' : '') }, symbolSvg(s, lit ? this.pickColour : -1, 'sym'));
      btn.dataset.look = look;
      btn.dataset.lit = String(lit);
      btn.ariaLabel = this.pickColour >= 0 ? `${COLOUR_NAMES[this.pickColour]} ${SHAPE_NAMES[s]}` : SHAPE_NAMES[s];
      if (onBoard) btn.ariaLabel += lens ? ', show on the board' : ', show its copies on the board';
      else if (look === 'have') btn.ariaLabel += ', already in this box';
      else if (look === 'out') btn.ariaLabel += ', its board row or column already has it';
      else if (look === 'need') btn.ariaLabel += ps.shapeAction === 'check' ? ', missing: tap to check where it can go' : ', missing from this box';
      if (onBoard) {
        if (checking) btn.ariaLabel += ': tap again to clear';
      } else if (lens) btn.ariaLabel += checking ? ', showing in the margins: tap again to clear' : ', show in the margins';
      else if (checking) {
        btn.ariaLabel += ', checking: tap again to clear';
        btn.setAttribute('aria-pressed', 'true');
      }
      if (lens && checking) btn.setAttribute('aria-pressed', 'true');
      // The shape being checked stays tappable so the check can always be cleared, even in a
      // box opened from the Map that already has that symbol.
      btn.disabled = !lens && !checking && (!ps.shapesEnabled || look === 'have' || look === 'out');
      btn.onclick = () => this.pickShapeTap(s);
      shapes.append(btn);
    }
    wrap.append(colours, shapes);
    return wrap;
  }

  // ---------- input ----------

  /**
   * Swipes move to the neighbouring box. The area has `touch-action: none`, so the browser
   * never takes a vertical drag as a page scroll (which would fire pointercancel and lose the
   * swipe on iOS and Android). Only the first touch counts.
   */
  private bindSwipe(el: HTMLElement) {
    let id = -1;
    let sx = 0;
    let sy = 0;
    let swiped = false;
    el.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      id = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      swiped = false;
    });
    el.addEventListener('pointercancel', (e) => {
      if (e.pointerId === id) id = -1;
    });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== id) return;
      id = -1;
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
    // Tapping any cell leaves the box check, so the board shows plainly again.
    this.checkSymbol = -1;
    if (this.game.board[i] >= 0) {
      this.selected = -1;
    } else {
      this.selected = this.selected === i ? -1 : i;
    }
    this.render();
  }

  private pickColourTap(c: number) {
    this.pickColour = this.pickColour === c ? -1 : c;
    this.pickShape = -1;
    // A check belongs to its colour: a different colour starts a fresh question.
    if (this.checkSymbol >= 0 && colourOf(this.checkSymbol) !== this.pickColour) this.checkSymbol = -1;
    this.render();
  }

  private pickShapeTap(shape: number) {
    if (this.pickColour < 0) {
      this.pickShape = this.pickShape === shape ? -1 : shape;
      this.render();
      return;
    }
    const s = symbolOf(this.pickColour, shape);
    const action = this.view === 'box' ? this.pickerNow().shapeAction : 'check';
    if (action === 'check' || this.checkSymbol === s) {
      // It only reads the board. Tapping the same shape again clears it.
      this.checkSymbol = this.checkSymbol === s ? -1 : s;
      this.render();
      return;
    }
    if (action !== 'place' || this.selected < 0) {
      if (this.help.hints) this.toast('Tap an empty cell first.');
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
    this.pickShape = -1;
    this.checkSymbol = -1;
    if (this.compassBox === boxOf(cell)) this.compassBox = -1;
    if (res.completions.some((c) => c.kind === 'box')) this.flashBox = boxOf(cell);
    this.save();
    this.render();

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

  private toggleCompass() {
    if (this.compassBox >= 0) {
      this.compassBox = -1;
    } else {
      const target = this.game.compass(this.currentBox);
      if (target < 0) return this.toast(this.help.hints ? 'No simple move left to point at.' : 'None left');
      this.compassBox = target;
    }
    this.render();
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

