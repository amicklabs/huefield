import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { generate } from '../src/core/generator';
import { symbolOf } from '../src/core/grid';
import { Game } from '../src/game/state';
import { DEFAULT_SETTINGS, SETTINGS_KEY, helpFor, loadSettings, profileFor, saveSettings } from '../src/settings';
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

  it('defaults select the normal economy', () => {
    expect(profileFor(DEFAULT_SETTINGS)).toBe('normal');
    expect(profileFor({ ...DEFAULT_SETTINGS, cheater: true })).toBe('cheater');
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

  it('an existing game save is untouched by settings and loads unchanged under either mode', () => {
    const puzzle = generate('settings-tests', { targetGivenShare: 0.6 });
    const g = Game.fromPuzzle(puzzle, 0.6);
    const save = JSON.stringify(g.toSave());
    const store = memoryStore({ 'huefield:v1': save });
    saveSettings(store, { cheater: true, hints: true, colourNames: true });
    expect(store.raw.get('huefield:v1')).toBe(save);
    for (const cheater of [false, true]) {
      const h = Game.fromSave(JSON.parse(save), profileFor({ ...DEFAULT_SETTINGS, cheater }));
      expect(JSON.stringify(h.toSave())).toBe(save);
    }
  });
});

describe('gating', () => {
  it('help is off by default and on in cheater mode', () => {
    const off = helpFor(DEFAULT_SETTINGS);
    const on = helpFor({ ...DEFAULT_SETTINGS, cheater: true });
    for (const k of ['cellCould', 'ringNeeds', 'pickerLimits', 'sureMoves', 'boxCheck'] as const) {
      expect(off[k]).toBe(false);
      expect(on[k]).toBe(true);
    }
    // Cheater mode alone doesn't bring the words back.
    expect(on.hints).toBe(false);
    expect(on.colourNames).toBe(false);
  });

  it('hints and colour names follow their own settings', () => {
    expect(helpFor({ ...DEFAULT_SETTINGS, hints: true })).toMatchObject({ hints: true, colourNames: false, cellCould: false });
    expect(helpFor({ ...DEFAULT_SETTINGS, colourNames: true })).toMatchObject({ hints: false, colourNames: true, boxCheck: false });
  });

  // The box has colour 2's circle and star; the selected cell could only be colour 2's triangle.
  const inBox = new Set([symbolOf(2, 0), symbolOf(2, 4)]);
  const boxHas = (s: number) => inBox.has(s);
  const cands = [symbolOf(2, 2)];
  const picker = (cheater: boolean, selected: number, pickColour: number, checkSymbol = -1) =>
    pickerState(
      boxPickerInput(helpFor({ ...DEFAULT_SETTINGS, cheater }), { mode: 'place', selected, pickColour, checkSymbol }, boxHas, selected >= 0 ? cands : null),
    );

  it('without cheater mode the picker allows any colour and shape', () => {
    const s = picker(false, 40, 2);
    expect(s.shapes).toEqual(new Array(6).fill('plain'));
    expect(s.dimColours).toEqual(new Array(6).fill(false));
    expect(s).toMatchObject({ shapesEnabled: true, shapeAction: 'place' });
    expect(picker(false, 40, 0).dimColours).toEqual(new Array(6).fill(false));
  });

  it('without cheater mode there is no box check', () => {
    const s = picker(false, -1, 2, symbolOf(2, 1));
    expect(s.shapeAction).toBe(null);
    expect(s.shapesEnabled).toBe(false);
    expect(s.shapes).toEqual(new Array(6).fill('plain'));
  });

  it('in cheater mode the picker is limited to the cell and the box check works', () => {
    const s = picker(true, 40, 2);
    expect(s.shapes).toEqual(['have', 'out', 'need', 'out', 'have', 'out']);
    expect(s.dimColours).toEqual([true, true, false, true, true, true]);
    expect(picker(true, -1, 2)).toMatchObject({ shapeAction: 'check', shapesEnabled: true });
  });

  it('cheater mode uses the cheap economy', () => {
    expect(config.economy[profileFor({ ...DEFAULT_SETTINGS, cheater: true })].cost.compass).toBeLessThan(
      config.economy[profileFor(DEFAULT_SETTINGS)].cost.compass,
    );
  });
});
