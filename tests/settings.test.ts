import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { symbolOf } from '../src/core/grid';
import { Game } from '../src/game/state';
import { DEFAULT_SETTINGS, SETTINGS_KEY, helpFor, loadSettings, saveSettings } from '../src/settings';
import { boxPickerInput, pickerState } from '../src/ui/pickerState';

/** A Map-backed stand-in for localStorage. */
function memoryStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    raw: m,
  };
}

describe('settings defaults', () => {
  it('everything is off by default', () => {
    expect(DEFAULT_SETTINGS).toEqual({ cheater: false, hints: false, colourNames: false });
    expect(loadSettings(memoryStore())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('settings persistence', () => {
  it('round-trips through storage under its own key', () => {
    const store = memoryStore();
    const s = { cheater: true, hints: false, colourNames: true };
    saveSettings(store, s);
    expect([...store.raw.keys()]).toEqual([SETTINGS_KEY]);
    expect(loadSettings(store)).toEqual(s);
  });

  it('fills missing values with defaults and ignores wrong types and unknown keys', () => {
    const store = memoryStore({ [SETTINGS_KEY]: JSON.stringify({ hints: true, cheater: 'yes', extra: 1 }) });
    expect(loadSettings(store)).toEqual({ cheater: false, hints: true, colourNames: false });
  });

  it('falls back to defaults on corrupt data or broken storage', () => {
    expect(loadSettings(memoryStore({ [SETTINGS_KEY]: '{not json' }))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStore({ [SETTINGS_KEY]: 'null' }))).toEqual(DEFAULT_SETTINGS);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(broken, DEFAULT_SETTINGS)).not.toThrow();
  });

  it('settings saved with keys that are gone still load, without them', () => {
    // Older versions saved more than today's three switches; those keys are dropped.
    const old = { cheater: true, hints: true, colourNames: false, cellCould: true, ringNeeds: false, pickerLimits: true, needLines: true };
    const store = memoryStore({ [SETTINGS_KEY]: JSON.stringify(old) });
    expect(loadSettings(store)).toEqual({ cheater: true, hints: true, colourNames: false });
    saveSettings(store, loadSettings(store));
    expect(JSON.parse(store.raw.get(SETTINGS_KEY)!)).toEqual({ cheater: true, hints: true, colourNames: false });
  });

  it('settings saved while the Filter existed still load, without it', () => {
    const store = memoryStore({ [SETTINGS_KEY]: JSON.stringify({ cheater: true, hints: false, colourNames: true, filter: true }) });
    expect(loadSettings(store)).toEqual({ cheater: true, hints: false, colourNames: true });
  });

  it('a game save carrying old Filter state still loads, and drops it on the next save', () => {
    const puzzle = generate('settings-filter', { targetGivenShare: 0.6 });
    const g = Game.fromPuzzle(puzzle, 0.6);
    const clean = g.toSave();
    const old = { ...clean, filter: true, filterOn: true, filterColour: 2 };
    const h = Game.fromSave(JSON.parse(JSON.stringify(old)));
    expect(Array.from(h.board)).toEqual(Array.from(g.board));
    expect(JSON.stringify(h.toSave())).toBe(JSON.stringify(clean));
  });

  it('an existing game save is untouched by settings and loads unchanged', () => {
    const puzzle = generate('settings-tests', { targetGivenShare: 0.6 });
    const g = Game.fromPuzzle(puzzle, 0.6);
    const save = JSON.stringify(g.toSave());
    const store = memoryStore({ 'huefield:v1': save });
    saveSettings(store, { cheater: true, hints: true, colourNames: true });
    expect(store.raw.get('huefield:v1')).toBe(save);
    const h = Game.fromSave(JSON.parse(save));
    expect(JSON.stringify(h.toSave())).toBe(save);
  });
});

describe('gating', () => {
  it('greying the cells a checked symbol cannot use is cheater mode only', () => {
    expect(helpFor({ ...DEFAULT_SETTINGS }).boxShade).toBe(false);
    expect(helpFor({ ...DEFAULT_SETTINGS, cheater: true }).boxShade).toBe(true);
  });

  it('bookkeeping is free in normal play: the box check', () => {
    for (const cheater of [false, true]) expect(helpFor({ ...DEFAULT_SETTINGS, cheater }).boxCheck).toBe(true);
  });

  it('nothing that needs a selected cell is left: no needs lists, could-be, rings or limited picker', () => {
    for (const cheater of [false, true]) {
      const help = helpFor({ ...DEFAULT_SETTINGS, cheater, hints: true });
      for (const k of ['needLines', 'cellCould', 'ringNeeds', 'pickerLimits']) expect(k in help).toBe(false);
    }
  });

  it('the Filter is gone in both modes', () => {
    for (const cheater of [false, true]) {
      const help = helpFor({ ...DEFAULT_SETTINGS, cheater, hints: true });
      expect(Object.keys(help).some((k) => /filter/i.test(k))).toBe(false);
    }
  });

  it('reasoning help needs cheater mode: greyed cells, sure moves and Compass', () => {
    const off = helpFor(DEFAULT_SETTINGS);
    const on = helpFor({ ...DEFAULT_SETTINGS, cheater: true });
    for (const k of ['boxShade', 'sureMoves', 'compass'] as const) {
      expect(off[k]).toBe(false);
      expect(on[k]).toBe(true);
    }
    // Cheater mode alone doesn't bring the words back.
    expect(on.hints).toBe(false);
    expect(on.colourNames).toBe(false);
  });

  it('Spotlight is gone in both modes', () => {
    for (const cheater of [false, true]) {
      const help = helpFor({ ...DEFAULT_SETTINGS, cheater });
      expect(Object.keys(help).some((k) => /spot/i.test(k))).toBe(false);
    }
  });

  it('hints and colour names follow their own settings', () => {
    expect(helpFor({ ...DEFAULT_SETTINGS, hints: true })).toMatchObject({ hints: true, colourNames: false, boxShade: false });
    expect(helpFor({ ...DEFAULT_SETTINGS, colourNames: true })).toMatchObject({ hints: false, colourNames: true, compass: false });
  });

  // The box has colour 2's circle and star.
  const inBox = new Set([symbolOf(2, 0), symbolOf(2, 4)]);
  const boxHas = (s: number) => inBox.has(s);
  const picker = (cheater: boolean, pickColour: number, pickSymbol = -1) =>
    pickerState(boxPickerInput(helpFor({ ...DEFAULT_SETTINGS, cheater }), { pickColour, pickSymbol }, boxHas));

  it('in both modes a colour lights the shapes the box is missing', () => {
    for (const cheater of [false, true]) {
      expect(picker(cheater, 2).shapes).toEqual(['have', 'need', 'need', 'need', 'have', 'need']);
      expect(picker(cheater, 2)).toMatchObject({ shapesEnabled: true, shapeAction: 'pick' });
    }
  });

  it('only cheater mode greys the cells where the picked symbol cannot go', () => {
    expect(boxPickerInput(helpFor(DEFAULT_SETTINGS), { pickColour: 2, pickSymbol: symbolOf(2, 1) }, boxHas).shade).toBe(false);
    expect(boxPickerInput(helpFor({ ...DEFAULT_SETTINGS, cheater: true }), { pickColour: 2, pickSymbol: symbolOf(2, 1) }, boxHas).shade).toBe(true);
    expect(picker(true, 2, symbolOf(2, 1)).hint).toMatch(/Greyed/);
    expect(picker(false, 2, symbolOf(2, 1)).hint).not.toMatch(/Greyed/);
  });
});
