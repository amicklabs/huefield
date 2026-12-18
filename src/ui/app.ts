// The app shell: header, the Map and Box views, tools, picker, celebrations and saving.

import { config } from '../config';
import { BOX, CELLS, N, boxOf, boxOrigin, cellAt, colourOf, rowOf, colOf, shapeOf, symbolOf } from '../core/grid';
import type { Puzzle } from '../core/generator';
import { generateInWorker, randomSeed } from '../generate';
import { Game, streakPips, type PlaceResult, type SaveData } from '../game/state';
import { helpFor, loadSettings, saveSettings, type Help, type Settings } from '../settings';
import { BoardCanvas } from './boardCanvas';
import { boxDirection, boxLabel, boxLocator, boxPlace } from './boxNames';
import { boxStatusText } from './boxStatus';
import { mapLines } from './mapLines';
import { MARGIN_VIEW, marginLayout } from './marginLayout';
import { pickDim } from './pickHighlight';
import { boardPickerState, boxPickerInput, cellTap, colourTap, pickerState, type PickerState } from './pickerState';
import { returnToMap } from './placement';
import { rewardText } from './rewardText';
import { SWIPE, dragOffset, easeOut, releaseVelocity, settleDuration, settleIndex, type Sample } from './swipePhysics';
import { COLOURS, COLOUR_NAMES, SHAPE_NAMES, colourSwatch, symbolEl, symbolName, symbolSvg } from './symbols';

type View = 'map' | 'box';

const SAVE_KEY = 'huefield:v1';
const VIEW_KEY = 'huefield:view';

/** The dark gap (px) between neighbouring boxes on the track while dragging, so each box reads as one. */
const PANEL_GAP = 8;

/** A touch on the Box view, and once it moves, the drag of the grid. */
interface Drag {
  id: number;
  /** Where the touch went down. */
  sx: number;
  sy: number;
  /** The axis the drag locked to, or null while it is still a tap. */
  axis: 'x' | 'y' | null;
  /** Finger position along the axis where the grid's offset is zero. */
  origin: number;
  /** The current box's place (0 to 5) along the axis, and the step from one box to the next in px. */
  index: number;
  size: number;
  /** The finger's offset, and the grid's after the edge's resistance. */
  offset: number;
  shown: number;
  samples: Sample[];
  /** The box grids on the track by place along the axis. */
  panels: Map<number, HTMLElement>;
  viewport: HTMLElement;
  track: HTMLElement;
  frame: number;
}

const COMPASS_HELP = 'Point to the nearest box with a move you can find by scanning';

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
  pickColour = -1;
  /**
   * Shape picked with no colour, or -1. It narrows the Box view margins to that shape's six
   * colours and, on the Map, fades every other shape. Picking a colour turns it into a symbol.
   */
  pickShape = -1;
  /** The symbol carried between views. Only a box that still needs it can use it. */
  checkSymbol = -1;
  compassBox = -1;
  lastGenMs = 0;
  private bounce: { cell: number; symbol: number } | null = null;
  /** The touch in progress on the Box view, if any. */
  private drag: Drag | null = null;
  /** A drag happened since the last touch went down, so the click that can follow is no tap. */
  private dragged = false;
  /** The grid is gliding to rest after a drag. */
  private settling = false;
  /** How the last drag was let go, for the swipe check and for tuning from devtools. */
  lastRelease: { offset: number; velocity: number; boxes: number } | null = null;
  /** A redraw was held back while a finger was down or the grid was settling. */
  private renderPending = false;
  private mapCanvas = new BoardCanvas('mapCanvas');

  async start() {
    this.bindChrome();
    const save = loadSave();
    if (save?.v === 1) {
      this.game = Game.fromSave(save);
      try {
        const v = localStorage.getItem(VIEW_KEY) as View | null;
        // Anything else, such as the old Cross view, opens on the Map.
        if (v === 'map' || v === 'box') this.view = v;
      } catch {
        /* storage unavailable */
      }
      this.afterNewGame(false);
    } else {
      await this.newGame(randomSeed(), config.generator.targetGivenShare);
    }
  }

  // ---------- game lifecycle ----------

  async newGame(seed: string, share: number, boxOnly = false) {
    const loading = $('loading');
    loading.hidden = false;
    $('loadingText').textContent = `Building puzzle "${seed}"…`;
    const bar = $('loadingBar');
    bar.style.width = '0%';
    const { puzzle, ms } = await generateInWorker({ seed, share, boxOnly }, (done, total) => {
      bar.style.width = `${(100 * done) / total}%`;
    });
    this.lastGenMs = ms;
    console.info(`[huefield] generated seed=${seed}${boxOnly ? ' box-only' : ''} givens=${puzzle.givenCount} (${((100 * puzzle.givenCount) / CELLS).toFixed(1)}%) in ${ms.toFixed(0)} ms`);
    loading.hidden = true;
    this.startPuzzle(puzzle, share, boxOnly);
  }

  startPuzzle(puzzle: Puzzle, share: number, boxOnly = false) {
    this.game = Game.fromPuzzle(puzzle, share, boxOnly);
    this.afterNewGame(true);
  }

  private afterNewGame(fresh: boolean) {
    this.pickColour = -1;
    this.pickShape = -1;
    this.checkSymbol = -1;
    this.compassBox = -1;
    if (fresh) {
      // Start on the box with the most moves.
      this.currentBox = this.game.rankedBoxes()[0]?.box ?? 0;
      this.view = 'map';
    } else if (this.game.lastCell >= 0 && this.view === 'map') {
      this.currentBox = boxOf(this.game.lastCell);
      this.checkSymbol = this.game.board[this.game.lastCell];
      this.pickColour = colourOf(this.checkSymbol);
    }
    this.save();
    this.render();
  }

  save(view = this.view) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.game.toSave()));
      localStorage.setItem(VIEW_KEY, view);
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
    window.addEventListener('resize', () => {
      if ($('app').inert) this.renderPending = true;
      else this.render();
    });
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
      void this.newGame(seed, share, $<HTMLInputElement>('boxOnlyInput').checked);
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
    $<HTMLInputElement>('boxOnlyInput').checked = this.game.boxOnly;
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
    if ($('app').inert) return;
    if (['newGame', 'settings', 'stats'].some((id) => $<HTMLDialogElement>(id).open)) return;
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
    };
    // A key press is no drag, so a click it makes on a cell can place.
    this.dragged = false;
    if (this.view === 'box' && dirs[e.key]) {
      e.preventDefault();
      if (!this.drag && !this.settling) this.moveBox(...dirs[e.key]);
    } else if (e.key === 'Escape') {
      this.checkSymbol = -1;
      this.render();
    }
  }

  // ---------- rendering ----------

  render() {
    if (!this.game) return;
    // Never redraw under a finger or a gliding grid; draw once it's done.
    if (this.drag || this.settling) {
      this.renderPending = true;
      return;
    }
    this.renderPending = false;
    this.renderHeader();
    document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => {
      const on = b.dataset.view === this.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    for (const v of ['map', 'box'] as View[]) $(`${v}View`).hidden = v !== this.view;
    if (this.view === 'map') this.renderMap();
    else this.renderBox();
  }

  private renderHeader() {
    const g = this.game;
    const pct = (100 * g.filled) / CELLS;
    $('overallBar').style.width = `${pct}%`;
    $('overallBar').closest('.overall')!.ariaLabel = `Overall progress ${Math.floor(pct)}%`;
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

  /** The board's pick, as the Map fades for it. */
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

  private renderMap() {
    const root = $('mapView');
    const g = this.game;
    // The locator sits where the Box view has it: centred, or on the left in cheater mode, where
    // the Box view puts the sure-move line beside it. Tapping it opens the box it marks.
    const b = this.currentBox;
    const locator = this.locator(b);
    locator.setAttribute('aria-label', `${locator.getAttribute('aria-label')}. Tap to open it.`);
    locator.onclick = () => this.openBox(b);
    const cheat = this.help.sureMoves || this.help.compass;
    const head = h('div', { class: 'boxHead mapHead' + (cheat ? ' left' : '') }, locator);
    const wrap = h('div', { class: 'mapWrap' });
    root.replaceChildren(head, wrap);
    const headRoom = head.offsetHeight + parseFloat(getComputedStyle(head).marginBottom);
    const room = this.boardRoom(wrap, root.clientHeight - headRoom);
    this.mapCanvas.layout(room, { gap: 4, margin: 7 });
    // The canvas rounds down to whole boxes; centring it in the full square keeps the locator
    // where the Box view's is, since the box and its margins fill that same square.
    wrap.style.height = `${room}px`;
    const byShape = this.pickColour < 0 ? [] : Array.from({ length: BOX }, (_, k) =>
      mapLines(g.board, symbolOf(this.pickColour, k), g.lastCell),
    );
    const lines = this.checkSymbol >= 0 ? byShape[shapeOf(this.checkSymbol)] : undefined;
    const colour = COLOURS[this.pickColour];
    this.mapCanvas.draw(g, {
      compassBox: this.compassBox,
      dim: pickDim(g.board, this.boardPick()),
      crossings: lines && { lines, colour },
    });
    wrap.append(this.mapCanvas.canvas);
    if (lines && g.lastCell >= 0 && g.board[g.lastCell] === this.checkSymbol) {
      wrap.append(this.mapCanvas.trace(g.lastCell, colour));
    }
    this.mapCanvas.canvas.onclick = (e) => {
      const r = this.mapCanvas.canvas.getBoundingClientRect();
      const b = this.mapCanvas.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (b >= 0) this.openBox(b);
    };
    this.mapCanvas.canvas.setAttribute('role', 'img');
    this.mapCanvas.canvas.setAttribute('aria-label', 'World map of 36 boxes. Tap a box to open it.');
    const ps = boardPickerState(this.pickColour, this.pickShape, this.checkSymbol);
    ps.leads = byShape.map((shape) => shape.lead);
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

  /**
   * Open a box in the close-up. The pick comes along, from the Map or from another box, so a
   * symbol picked once can be placed box after box.
   */
  openBox(b: number) {
    this.currentBox = b;
    if (this.compassBox === b) this.compassBox = -1;
    this.setView('box');
  }

  moveBox(dr: number, dc: number) {
    const r = ((this.currentBox / BOX) | 0) + dr;
    const c = (this.currentBox % BOX) + dc;
    if (r < 0 || r >= BOX || c < 0 || c >= BOX) return;
    this.currentBox = r * BOX + c;
    if (this.compassBox === this.currentBox) this.compassBox = -1;
    this.render();
  }

  private boxSymbol(b = this.currentBox) {
    return this.checkSymbol >= 0 && this.game.boxHas(b, this.checkSymbol) ? -1 : this.checkSymbol;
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

    // The header: the locator map, and in cheater mode the sure-move line and the Compass beside it.
    const filled = g.boxFilled(b);
    const locator = this.locator(b);
    // The locator toggles: on the Map it opens this box, here it goes back to the Map, so the
    // thumb can switch views at the top of the screen as well as at the tabs.
    locator.setAttribute('aria-label', `${locator.getAttribute('aria-label')}. Tap for the map.`);
    locator.onclick = () => this.setView('map');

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
    const head = h('div', { class: 'boxHead' + (status || compass ? ' withStatus' : '') }, locator, status, compass);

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
    // Quiet by default: without hints the picked shape and the margins say it all.
    const symbol = this.boxSymbol();
    if (symbol >= 0 && help.hints)
      banners.append(this.banner('check', [symbolEl(symbol, 'sym inline'), help.boxShade ? `Where ${symbolName(symbol)} can go in this box` : `Placing ${symbolName(symbol)}`], () => {
        this.checkSymbol = -1;
      }));

    // The board: margins along the top and left, and the cells in a viewport of their own. A
    // drag moves only the cells, on a track that also carries the neighbouring boxes.
    const board = h('div', { class: 'boxBoard' });
    board.append(h('div', { class: 'corner' }));
    for (let k = 0; k < BOX; k++) {
      const used = g.usedOutsideBox(N + c0 + k, b);
      const m = this.marginMatrix(used, `Board column ${c0 + k + 1} uses elsewhere`, 'colMargin');
      m.style.gridArea = `1 / ${k + 2}`;
      board.append(m);
    }
    for (let rr = 0; rr < BOX; rr++) {
      const used = g.usedOutsideBox(r0 + rr, b);
      const m = this.marginMatrix(used, `Board row ${r0 + rr + 1} uses elsewhere`, 'rowMargin');
      m.style.gridArea = `${rr + 2} / 1`;
      board.append(m);
    }
    const track = h('div', { class: 'gridTrack' }, this.boxGrid(b, true));
    const viewport = h('div', { class: 'gridViewport' }, track);
    board.append(viewport);

    const ps = this.pickerNow();
    const hint = help.hints ? h('p', { class: 'hint', textContent: ps.hint }) : null;

    // The whole view (locator, banners, margins, cells and the room around them) takes swipes,
    // but only the cells move with the finger.
    const swipe = h('div', { class: 'swipeArea' }, head, banners, board);
    this.bindSwipe(swipe, viewport, track);
    root.replaceChildren(swipe);
    this.renderDock(ps, hint);
  }

  /**
   * The 36 cells of box b. The live grid is the current box; the others are the neighbours a
   * drag brings into view, drawn the same but inert, and gone once the drag settles.
   */
  private boxGrid(b: number, live: boolean) {
    const g = this.game;
    const origin = boxOrigin(b);
    const r0 = rowOf(origin);
    const c0 = colOf(origin);
    const symbol = this.boxSymbol(b);
    const check = symbol >= 0 && this.help.boxShade ? g.boxCheck(b, symbol) : null;
    const ruledOut = new Set(check?.crossed);
    const grid = h('div', { class: 'boxGrid' });
    if (!live) {
      grid.inert = true;
      grid.setAttribute('aria-hidden', 'true');
    }
    for (let rr = 0; rr < BOX; rr++) {
      for (let cc = 0; cc < BOX; cc++) {
        const i = cellAt(r0 + rr, c0 + cc);
        const v = g.board[i];
        const cell = h('button', { class: 'cell' });
        if (g.isGiven[i]) cell.classList.add('given');
        if (ruledOut.has(i)) cell.classList.add('ruledOut');
        if (v >= 0) {
          cell.append(symbolEl(v));
          cell.ariaLabel = `${symbolName(v)}${g.isGiven[i] ? ', given' : ''}`;
        } else {
          cell.ariaLabel = `Empty cell, board row ${rowOf(i) + 1}, board column ${colOf(i) + 1}`;
          if (check) cell.ariaLabel += ruledOut.has(i) ? `, ${symbolName(symbol)} can't go here` : `, ${symbolName(symbol)} could go here`;
          if (this.bounce?.cell === i) {
            cell.classList.add('bounce');
            cell.append(symbolEl(this.bounce.symbol));
          }
        }
        if (live) {
          // A click that follows a drag, lands during a settle or reaches a cell already
          // redrawn away is never a tap.
          cell.onclick = () => {
            if (this.dragged || this.settling || $('app').inert || !cell.isConnected) return;
            void this.tapCell(i, cell);
          };
        }
        grid.append(cell);
      }
    }
    return grid;
  }

  /** The 6x6 locator for box b: finished boxes, the Compass target and box b itself. */
  private locator(b: number) {
    const g = this.game;
    const locator = boxLocator(b, (x) => g.boxFilled(x) === N, this.compassBox);
    locator.setAttribute('role', 'img');
    locator.removeAttribute('aria-hidden');
    locator.setAttribute('aria-label', `${boxLabel(b)}, ${boxPlace(b)}, ${g.boxFilled(b)} of 36 filled`);
    return locator;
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
    const symbol = this.boxSymbol();
    if (symbol >= 0) return shapeOf(symbol);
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

  private pickerNow(): PickerState {
    const b = this.currentBox;
    return pickerState(
      boxPickerInput(this.help, { pickColour: this.pickColour, pickSymbol: this.checkSymbol }, (s) => this.game.boxHas(b, s)),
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
      const checking = lens ? this.pickShape === s : look !== 'have' && this.checkSymbol === symbolOf(this.pickColour, s);
      // Lit shapes show in the picked colour and the rest stay grey. Only the icon changes;
      // the button keeps its look, apart from the ring on the shape being checked.
      const lit = this.pickColour >= 0 && (look === 'need' || look === 'plain');
      const btn = h('button', { class: 'pick shapePick' + (checking ? ' on' : '') }, symbolSvg(s, lit ? this.pickColour : -1, 'sym'));
      btn.dataset.look = look;
      btn.dataset.lit = String(lit);
      btn.ariaLabel = this.pickColour >= 0 ? `${COLOUR_NAMES[this.pickColour]} ${SHAPE_NAMES[s]}` : SHAPE_NAMES[s];
      if (onBoard) {
        btn.ariaLabel += lens ? ', show on the board' : ', show its copies on the board';
        if (ps.leads?.[s]) {
          btn.classList.add('lead');
          btn.style.setProperty('--lead', COLOURS[this.pickColour]);
          btn.ariaLabel += ', promising row or column';
        }
      } else if (look === 'have') btn.ariaLabel += ', already in this box';
      else if (look === 'need') btn.ariaLabel += ', missing from this box';
      if (onBoard) {
        if (checking) btn.ariaLabel += ': tap again to clear';
      } else if (lens) btn.ariaLabel += checking ? ', showing in the margins: tap again to clear' : ', show in the margins';
      else if (checking) {
        btn.ariaLabel += ', picked: tap a cell to place it, or tap again to clear';
        btn.setAttribute('aria-pressed', 'true');
      }
      if (lens && checking) btn.setAttribute('aria-pressed', 'true');
      btn.disabled = !lens && (!ps.shapesEnabled || look === 'have');
      btn.onclick = () => this.pickShapeTap(s);
      shapes.append(btn);
    }
    wrap.append(colours, shapes);
    return wrap;
  }

  // ---------- input ----------

  /**
   * Dragging moves the box grid with the finger; letting go settles it on a whole box. A touch
   * anywhere in the area (locator, banners, margins or cells) drives the grid, but only the cells
   * move: the margins and the locator stay put and update once the grid has settled.
   *
   * The area has `touch-action: none` and a non-passive touchmove handler, so neither the browser
   * nor iOS Safari ever takes the drag as a page scroll or a rubber-band. Only the first touch
   * counts. A touch that moves more than SWIPE.dragSlop is a drag from then on, locked to the axis
   * it moved along first, and never a tap: the click that can follow it is dropped. The view is
   * not redrawn while a finger is down or the grid is settling (see render), so the elements under
   * the finger stay the ones the gesture started on.
   */
  private bindSwipe(area: HTMLElement, viewport: HTMLElement, track: HTMLElement) {
    area.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || this.settling) return;
      // A new first touch means the last one ended without telling us: let it go.
      if (this.drag) finish(this.drag, true);
      if (this.drag || this.settling) return;
      this.dragged = false;
      this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, axis: null, origin: 0, index: 0, size: 0, offset: 0, shown: 0, samples: [], panels: new Map(), viewport, track, frame: 0 };
    });
    area.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      if (!d.axis) {
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE.dragSlop) return;
        this.startDrag(d, Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y', dx, dy);
        try {
          area.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer is already gone */
        }
      }
      const p = d.axis === 'x' ? e.clientX : e.clientY;
      d.samples.push({ t: performance.now(), p });
      if (d.samples.length > 12) d.samples.shift();
      d.offset = p - d.origin;
      const line = d.index;
      d.shown = dragOffset(d.offset, d.size, line > 0, line < BOX - 1);
      if (!d.frame)
        d.frame = requestAnimationFrame(() => {
          d.frame = 0;
          this.paintTrack(d, d.shown);
        });
    });
    const finish = (d: Drag, cancelled: boolean) => {
      this.drag = null;
      if (!d.axis) {
        // A tap: let its click land first, then draw anything that waited.
        if (this.renderPending) setTimeout(() => this.render(), 0);
        return;
      }
      if (d.frame) cancelAnimationFrame(d.frame);
      const v = cancelled ? 0 : releaseVelocity(d.samples, performance.now());
      const target = cancelled ? d.index : settleIndex(d.index, d.offset, v, d.size, BOX);
      this.lastRelease = { offset: Math.round(d.offset), velocity: Math.round(v * 100) / 100, boxes: target - d.index };
      this.settle(d, target, v);
    };
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (this.drag && e.pointerId === this.drag.id) finish(this.drag, cancelled);
    };
    area.addEventListener('pointerup', (e) => end(e, false));
    area.addEventListener('pointercancel', (e) => end(e, true));
    area.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    area.addEventListener('click', (e) => {
      if (this.dragged || this.settling) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }

  /** The finger has moved far enough: lock the axis and lay the neighbouring boxes beside the grid. */
  private startDrag(d: Drag, axis: 'x' | 'y', dx: number, dy: number) {
    this.dragged = true;
    d.axis = axis;
    const b = this.currentBox;
    d.index = axis === 'x' ? b % BOX : (b / BOX) | 0;
    d.size = (axis === 'x' ? d.viewport.clientWidth : d.viewport.clientHeight) + PANEL_GAP;
    // Follow the finger from where the drag began, so the grid doesn't jump by the slop.
    const moved = axis === 'x' ? dx : dy;
    d.origin = (axis === 'x' ? d.sx : d.sy) + Math.sign(moved) * SWIPE.dragSlop;
    d.panels.set(d.index, d.track.firstElementChild as HTMLElement);
    for (const k of [d.index - 1, d.index + 1]) this.addPanel(d, k);
    d.track.classList.add('dragging');
  }

  /** Box `k` along the drag's line, drawn once beside the grid if it's on the board. */
  private addPanel(d: Drag, k: number) {
    if (k < 0 || k >= BOX || d.panels.has(k)) return;
    const b = this.currentBox;
    const box = d.axis === 'x' ? ((b / BOX) | 0) * BOX + k : k * BOX + (b % BOX);
    const panel = this.boxGrid(box, false);
    const k0 = k - d.index;
    const shift = `calc(${k0 * 100}% + ${k0 * PANEL_GAP}px)`;
    panel.style.transform = d.axis === 'x' ? `translate3d(${shift},0,0)` : `translate3d(0,${shift},0)`;
    d.panels.set(k, panel);
    d.track.append(panel);
  }

  private paintTrack(d: Drag, offset: number) {
    d.track.style.transform = d.axis === 'x' ? `translate3d(${offset}px,0,0)` : `translate3d(0,${offset}px,0)`;
  }

  /**
   * Glide the grid from where the finger left it to box `target` along the line, then move
   * there and redraw. With reduced motion it moves at once.
   */
  private settle(d: Drag, target: number, velocity: number) {
    this.settling = true;
    const step = Math.sign(target - d.index);
    for (let k = d.index + step; step && k !== target + step; k += step) this.addPanel(d, k);
    const from = d.shown;
    const to = (d.index - target) * d.size;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ms = reduced ? 0 : settleDuration(to - from, velocity, target - d.index);
    const done = () => {
      this.settling = false;
      d.track.classList.remove('dragging');
      if (target !== d.index) {
        const b = this.currentBox;
        this.currentBox = d.axis === 'x' ? ((b / BOX) | 0) * BOX + target : target * BOX + (b % BOX);
        if (this.compassBox === this.currentBox) this.compassBox = -1;
        this.render();
      } else {
        this.paintTrack(d, 0);
        for (const [k, panel] of d.panels) if (k !== d.index) panel.remove();
        if (this.renderPending) this.render();
      }
    };
    if (!ms) return done();
    const t0 = performance.now();
    const frame = (now: number) => {
      const x = (now - t0) / ms;
      this.paintTrack(d, from + (to - from) * easeOut(x));
      if (x < 1) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  }

  /** A tap on a cell: with a symbol picked, an empty cell takes it. Anything else does nothing. */
  private async tapCell(i: number, target: HTMLElement) {
    const s = cellTap(this.game.board[i], this.boxSymbol());
    if (s < 0) return;
    const res = this.game.place(i, s);
    if (!res.ok) {
      if (res.reason === 'wrong') {
        const bounce = { cell: i, symbol: s };
        this.bounce = bounce;
        this.save();
        this.render();
        setTimeout(() => {
          if (this.bounce !== bounce) return;
          this.bounce = null;
          this.render();
        }, 520);
      }
      return;
    }

    this.bounce = null;
    if (this.compassBox === boxOf(i)) this.compassBox = -1;
    this.save('map');
    this.renderHeader();
    const app = $('app');
    app.inert = true;
    try {
      await returnToMap(target, i, s, this.mapCanvas, () => {
        this.view = 'map';
        this.render();
      });
    } catch (error) {
      console.warn('Placement animation interrupted', error);
    } finally {
      app.inert = false;
      if (this.view !== 'map' || this.renderPending) this.setView('map');
    }
    this.placementRewards(s, res);
  }

  private pickColourTap(c: number) {
    const pick = this.boardPick();
    if (this.view === 'box') pick.symbol = this.boxSymbol();
    const next = colourTap(pick, c, this.view === 'box' ? (s) => this.game.boxHas(this.currentBox, s) : undefined);
    this.pickColour = next.colour;
    this.pickShape = next.shape;
    this.checkSymbol = next.symbol;
    this.render();
  }

  private pickShapeTap(shape: number) {
    if (this.pickColour < 0) {
      this.pickShape = this.pickShape === shape ? -1 : shape;
    } else {
      // Picking only reads the board. Tapping the picked shape again clears it.
      const s = symbolOf(this.pickColour, shape);
      this.checkSymbol = this.checkSymbol === s ? -1 : s;
    }
    this.render();
  }

  private placementRewards(s: number, res: Extract<PlaceResult, { ok: true }>) {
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

