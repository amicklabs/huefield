// What the picker offers, what the hint says and what a cell tap does, worked out from one
// place so they always agree. Pure, so it can be tested without a DOM.
//
// Play goes symbol first: pick a colour and a shape, look for where that symbol goes, then tap
// the cell. In the box close-up a picked colour lights the shapes the box is missing; tapping
// one picks that symbol. The margins narrow to it, and in cheater mode the empty cells where it
// can't go turn grey. Picking only reads the board, so it never costs a mistake; tapping an
// empty cell places the picked symbol, and a wrong one bounces.

import { BOX, shapeOf, symbolOf } from '../core/grid';
import type { Help } from '../settings';

/** How a shape button looks: lit (the box still needs it), dim because the box has it, or plain. */
export type ShapeLook = 'need' | 'have' | 'plain';

export interface PickerInput {
  /** Picked colour, or -1. */
  pickColour: number;
  /** Is this symbol already in the current box? Omit outside the box close-up. */
  boxHas?: (symbol: number) => boolean;
  /** Picked symbol (colour and shape), or -1. */
  pickSymbol?: number;
  /** Are the cells where the picked symbol can't go greyed (cheater mode)? */
  shade?: boolean;
}

export interface PickerState {
  hint: string;
  /** Can a shape be tapped right now? Shapes already in the box can't be, apart from the picked one. */
  shapesEnabled: boolean;
  /** What tapping a shape does: pick that symbol, or nothing. */
  shapeAction: 'pick' | null;
  /** Look of each of the 6 shape buttons for the picked colour. */
  shapes: ShapeLook[];
}

const plain = (): ShapeLook[] => new Array<ShapeLook>(BOX).fill('plain');

export function pickerState({ pickColour, boxHas, pickSymbol = -1, shade = false }: PickerInput): PickerState {
  const shapes = plain();
  if (pickColour >= 0 && boxHas) {
    for (let k = 0; k < BOX; k++) shapes[k] = boxHas(symbolOf(pickColour, k)) ? 'have' : 'need';
  }
  if (pickColour < 0)
    return { hint: 'Pick a colour and a shape, then tap the cell where it goes.', shapesEnabled: false, shapeAction: null, shapes };
  if (pickSymbol >= 0) {
    if (boxHas?.(pickSymbol))
      return { hint: 'This box already has it. Swipe to another box, or tap the shape again to clear it.', shapesEnabled: true, shapeAction: 'pick', shapes };
    return {
      hint: shade ? 'Greyed: cells where it can’t go. Tap the cell where it goes.' : 'Tap the cell where it goes.',
      shapesEnabled: true,
      shapeAction: 'pick',
      shapes,
    };
  }
  if (boxHas && !shapes.includes('need'))
    return { hint: 'This box has every shape of this colour. Pick another colour.', shapesEnabled: false, shapeAction: null, shapes };
  return {
    hint: boxHas ? 'Lit shapes are missing from this box. Pick one.' : 'Pick a shape.',
    shapesEnabled: true,
    shapeAction: 'pick',
    shapes,
  };
}

/** The picker input for the box close-up under the current settings. */
export function boxPickerInput(
  help: Pick<Help, 'boxShade'>,
  base: { pickColour: number; pickSymbol: number },
  boxHas: (symbol: number) => boolean,
): PickerInput {
  return { ...base, boxHas, shade: help.boxShade };
}

/**
 * The picker on the Map. Nothing is placed there: a colour lights every shape in that colour,
 * and tapping a shape picks that one symbol so only its copies stay bright on the board.
 * Every colour and shape can be tapped.
 */
export function boardPickerState(pickColour: number, pickShape: number, pickSymbol: number): PickerState {
  const hint =
    pickSymbol >= 0
      ? 'Bright: every copy of this symbol. Tap a box to place it there.'
      : pickColour >= 0
        ? 'Bright: everything in this colour. Tap a shape to narrow it to one symbol.'
        : pickShape >= 0
          ? 'Bright: this shape in every colour. Tap a colour to change.'
          : 'Pick a colour or a shape to see where it sits. Tap a box to open it.';
  return { hint, shapesEnabled: true, shapeAction: pickColour >= 0 ? 'pick' : null, shapes: plain() };
}

/** What is picked: a colour, a shape on its own, and the symbol when both are picked. -1 for none. */
export interface Picks {
  colour: number;
  /** Shape picked with no colour, or -1. */
  shape: number;
  /** Colour and shape picked together, or -1. */
  symbol: number;
}

/**
 * The pick after tapping colour c. A colour tap keeps the picked shape, the mirror of a
 * picked colour surviving shape taps: with a shape picked, tapping colours steps through that
 * shape in each colour, and tapping the picked colour again drops the colour and leaves the shape.
 */
export function colourTap(p: Picks, c: number): Picks {
  const shape = p.symbol >= 0 ? shapeOf(p.symbol) : p.shape;
  if (p.colour === c) return { colour: -1, shape, symbol: -1 };
  return { colour: c, shape: -1, symbol: shape >= 0 ? symbolOf(c, shape) : -1 };
}

/**
 * What tapping a cell in the box close-up does: the symbol to place, or -1 for nothing. Only
 * an empty cell takes a symbol, and only when a whole symbol (colour and shape) is picked.
 */
export function cellTap(cellValue: number, pickSymbol: number): number {
  if (cellValue >= 0 || pickSymbol < 0) return -1;
  return pickSymbol;
}

