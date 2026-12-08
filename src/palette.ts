// The six symbol colours, in colour-index order. Saved games store symbol numbers, not
// colours, so a theme or a tweak is a change to this file alone (then `npx tsx
// scripts/icons.ts` to redraw the app icons from it).
//
// Six distinct hues with short everyday names. The values were tuned together so every
// pair stays apart under simulated deuteranopia and protanopia as well as normal vision;
// tests/palette.test.ts checks the minimum pairwise difference.

export interface PaletteColour {
  name: string;
  hex: string;
}

export const PALETTE: readonly PaletteColour[] = [
  { name: 'red', hex: '#CC3629' },
  { name: 'orange', hex: '#EB8109' },
  { name: 'yellow', hex: '#F7EA61' },
  { name: 'green', hex: '#01B983' },
  { name: 'blue', hex: '#497CFF' },
  { name: 'purple', hex: '#834596' },
];

export const COLOURS = PALETTE.map((c) => c.hex);
export const COLOUR_NAMES = PALETTE.map((c) => c.name);
