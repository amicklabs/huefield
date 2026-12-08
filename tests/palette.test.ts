import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { N, colourOf } from '../src/core/grid';
import { Game, type SaveData } from '../src/game/state';
import { COLOURS, COLOUR_NAMES, PALETTE } from '../src/palette';
import { symbolName } from '../src/ui/symbols';
import { hexToRgb, toLab, visionDelta, type Vision } from './helpers/colourVision';

const pairs = () => {
  const out: [number, number][] = [];
  for (let i = 0; i < PALETTE.length; i++) for (let j = i + 1; j < PALETTE.length; j++) out.push([i, j]);
  return out;
};
const minDelta = (vision: Vision) => Math.min(...pairs().map(([i, j]) => visionDelta(COLOURS[i], COLOURS[j], vision)));
const idx = (name: string) => COLOUR_NAMES.indexOf(name);

describe('palette', () => {
  it('is six distinct hues with short everyday names, in spectrum order', () => {
    expect(COLOUR_NAMES).toEqual(['red', 'orange', 'yellow', 'green', 'blue', 'purple']);
    expect(COLOURS).toHaveLength(6);
    for (const hex of COLOURS) expect(hex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('keeps every pair apart with normal vision and the common colour blindness', () => {
    // CIEDE2000 above 10 reads as two different colours at a glance.
    expect(minDelta('normal')).toBeGreaterThan(20);
    expect(minDelta('deuteranopia')).toBeGreaterThan(15);
    expect(minDelta('protanopia')).toBeGreaterThan(15);
    expect(minDelta('tritanopia')).toBeGreaterThan(12);
  });

  it('keeps red apart from green and orange for red-green colour blindness', () => {
    for (const v of ['deuteranopia', 'protanopia'] as const) {
      expect(visionDelta(COLOURS[idx('red')], COLOURS[idx('green')], v)).toBeGreaterThan(15);
      expect(visionDelta(COLOURS[idx('red')], COLOURS[idx('orange')], v)).toBeGreaterThan(15);
    }
  });

  it('keeps every colour light enough to read as a small symbol on the dark UI', () => {
    for (const hex of COLOURS) expect(toLab(hexToRgb(hex))[0]).toBeGreaterThan(38);
  });
});

describe('saves from before the palette change', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/save-v1.json', import.meta.url), 'utf8')) as SaveData;

  it('load: symbol numbers and stats survive, and the old charge fields are dropped', () => {
    const g = Game.fromSave(old);
    const { charges, points, ...rest } = old as SaveData & { charges: number; points: number };
    expect(typeof charges).toBe('number');
    expect(typeof points).toBe('number');
    expect(g.toSave()).toEqual(rest);
    expect(g.filled).toBeGreaterThan(0);
  });

  it('name every stored symbol with the new colour names', () => {
    const g = Game.fromSave(old);
    for (const v of g.board) {
      if (v < 0) continue;
      expect(v).toBeLessThan(N);
      expect(symbolName(v).startsWith(`${COLOUR_NAMES[colourOf(v)]} `)).toBe(true);
    }
  });
});
