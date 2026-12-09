// The six symbol colours, in colour-index order. Saved games store symbol numbers, not
// colours, so a theme or a tweak is a change to this file alone (then `npx tsx
// scripts/icons.ts` to redraw the app icons from it).
//
// Six distinct hues with short everyday names, tuned for normal colour vision. The Map draws
// them on black boxes, so each one keeps at least 4.5:1 contrast against #000; red and purple
// were lightened for that, and purple leans towards magenta to stay clear of blue.
// tests/palette.test.ts checks the pairwise difference and the contrast. Colour-blind
// separation is left to a separate theme.

export interface PaletteColour {
  name: string;
  hex: string;
}

export const PALETTE: readonly PaletteColour[] = [
  { name: 'red', hex: '#E0443A' },
  { name: 'orange', hex: '#EB8109' },
  { name: 'yellow', hex: '#F7EA61' },
  { name: 'green', hex: '#01B983' },
  { name: 'blue', hex: '#497CFF' },
  { name: 'purple', hex: '#C46BE0' },
];

export const COLOURS = PALETTE.map((c) => c.hex);
export const COLOUR_NAMES = PALETTE.map((c) => c.name);
