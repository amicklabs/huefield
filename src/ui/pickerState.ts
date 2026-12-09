// What the picker offers and what the hint says, worked out from one place so the two
// always agree. Pure, so it can be tested without a DOM.
//
// In the box close-up the shapes do one of two things, decided by whether a cell is selected:
// - a cell selected: tapping a shape places that symbol in the cell. Only the shapes that
//   could go in that cell are lit (cheater mode only), the same symbols the "Could be" line
//   lists. Without cheater mode every shape is offered and a wrong one bounces;
// - no cell selected: a picked colour lights the shapes the box is missing, and tapping one
//   checks it, greying the empty cells in this box where it can't go. The check only reads
//   the board, so it can never cost a mistake. It is on in every mode.

import { BOX, colourOf, shapeOf, symbolOf } from '../core/grid';
import type { Help } from '../settings';

/**
 * How a shape button looks: lit (the box still needs it and, with a cell selected, it could
 * go in that cell), dim because the box has it, dim because the selected cell's board row or
 * column has it, or plain.
 */
export type ShapeLook = 'need' | 'have' | 'out' | 'plain';

export interface PickerInput {
  /** Selected empty cell, or -1. */
  selected: number;
  /** Picked colour, or -1. */
  pickColour: number;
  /** Is this symbol already in the current box? Omit outside the box close-up. */
  boxHas?: (symbol: number) => boolean;
  /** Symbol the box check is showing, or -1. */
  checkSymbol?: number;
  /** Could this symbol go in the selected cell? Omit outside the box close-up. */
  cellCould?: (symbol: number) => boolean;
}

export interface PickerState {
  hint: string;
  /** Can a shape be tapped right now? Shapes already in the box can't be, in place mode. */
  shapesEnabled: boolean;
  /** What tapping a shape does. */
  shapeAction: 'place' | 'check' | null;
  /** Look of each of the 6 shape buttons for the picked colour. */
  shapes: ShapeLook[];
  /** Colours to dim: with a cell selected, those with no symbol that could go in it. */
  dimColours: boolean[];
}

const plain = (): ShapeLook[] => new Array<ShapeLook>(BOX).fill('plain');

export function pickerState(input: PickerInput): PickerState {
  const dimColours = new Array<boolean>(BOX).fill(false);
  const { selected, cellCould } = input;
  if (selected >= 0 && cellCould) {
    for (let c = 0; c < BOX; c++) {
      let any = false;
      for (let k = 0; k < BOX; k++) if (cellCould(symbolOf(c, k))) any = true;
      dimColours[c] = !any;
    }
  }
  return { ...basicState(input), dimColours };
}

function basicState({ selected, pickColour, boxHas, checkSymbol = -1, cellCould }: PickerInput): Omit<PickerState, 'dimColours'> {
  const shapes = plain();
  if (pickColour >= 0 && boxHas) {
    for (let k = 0; k < BOX; k++) shapes[k] = boxHas(symbolOf(pickColour, k)) ? 'have' : 'need';
  }
  const needCount = shapes.filter((x) => x === 'need').length;

  if (selected < 0) {
    if (pickColour < 0)
      return {
        hint: 'Tap a cell to place a symbol, or pick a colour and a shape to check where it can go.',
        shapesEnabled: false,
        shapeAction: null,
        shapes,
      };
    if (boxHas && needCount === 0)
      return { hint: 'This box has every shape of this colour. Pick another colour.', shapesEnabled: false, shapeAction: null, shapes };
    if (checkSymbol >= 0)
      return {
        hint: 'Greyed: cells where it can’t go. Tap a cell to leave the check, or the shape again to clear it.',
        shapesEnabled: true,
        shapeAction: 'check',
        shapes,
      };
    return {
      hint: boxHas
        ? 'Lit shapes are missing from this box. Tap one to grey the cells where it can’t go.'
        : 'Tap an empty cell, then pick a shape.',
      shapesEnabled: !!boxHas,
      shapeAction: boxHas ? 'check' : null,
      shapes,
    };
  }
  if (cellCould) {
    // A cell selected in the box close-up: light only what could go in it.
    if (pickColour >= 0) {
      for (let k = 0; k < BOX; k++) {
        const s = symbolOf(pickColour, k);
        shapes[k] = cellCould(s) ? 'need' : boxHas?.(s) ? 'have' : 'out';
      }
    }
    if (pickColour < 0) return { hint: 'Pick a colour.', shapesEnabled: false, shapeAction: null, shapes };
    if (!shapes.includes('need'))
      return { hint: 'None of this colour fits this cell. Pick another colour.', shapesEnabled: false, shapeAction: null, shapes };
    return { hint: 'Pick a lit shape to place it.', shapesEnabled: true, shapeAction: 'place', shapes };
  }
  if (pickColour < 0) return { hint: 'Pick a colour to place in the selected cell.', shapesEnabled: false, shapeAction: null, shapes };
  if (boxHas && needCount === 0)
    return { hint: 'This box has every shape of this colour. Pick another colour.', shapesEnabled: false, shapeAction: null, shapes };
  return {
    hint: boxHas ? 'Pick a shape to place it. Dim shapes are already in this box.' : 'Pick a shape.',
    shapesEnabled: true,
    shapeAction: 'place',
    shapes,
  };
}

/**
 * The picker input for the box close-up under the current settings. With no cell selected the
 * box check works in every mode. With a cell selected and cheater mode off, the picker knows
 * nothing about the box or the cell: any colour and shape can be placed, and a wrong one bounces.
 */
export function boxPickerInput(
  help: Pick<Help, 'pickerLimits' | 'boxCheck'>,
  base: { selected: number; pickColour: number; checkSymbol: number },
  boxHas: (symbol: number) => boolean,
  candidates: readonly number[] | null,
): PickerInput {
  const could = candidates && help.pickerLimits ? new Set(candidates) : null;
  return {
    ...base,
    boxHas: help.pickerLimits || (help.boxCheck && base.selected < 0) ? boxHas : undefined,
    checkSymbol: help.boxCheck && base.selected < 0 ? base.checkSymbol : -1,
    cellCould: could ? (s) => could.has(s) : undefined,
  };
}

/**
 * The picker on the Map. No cell is selected there, so nothing is placed: a
 * colour lights every shape in that colour, and tapping a shape picks that one symbol so only
 * its copies stay bright on the board. Every colour and shape can be tapped.
 */
export function boardPickerState(pickColour: number, pickShape: number, pickSymbol: number): PickerState {
  const hint =
    pickSymbol >= 0
      ? 'Bright: every copy of this symbol. Tap the shape again to clear it.'
      : pickColour >= 0
        ? 'Bright: everything in this colour. Tap a shape to narrow it to one symbol.'
        : pickShape >= 0
          ? 'Bright: this shape in every colour. Tap a colour to change.'
          : 'Pick a colour or a shape to see where it sits. Tap a box to open it.';
  return {
    hint,
    shapesEnabled: true,
    shapeAction: pickColour >= 0 ? 'check' : null,
    shapes: plain(),
    dimColours: new Array<boolean>(BOX).fill(false),
  };
}

/** What is picked: a colour, a shape on its own, and the symbol when both are picked. -1 for none. */
export interface Picks {
  colour: number;
  /** Shape picked with no colour, or -1. */
  shape: number;
  /** Colour and shape picked together (a box check), or -1. */
  symbol: number;
}

/**
 * The pick after tapping colour c. With no cell selected, a colour tap keeps the picked shape,
 * the mirror of a picked colour surviving shape taps: with a shape picked, tapping colours
 * steps through that shape in each colour, and tapping the picked colour again drops the
 * colour and leaves the shape. With a cell selected the colour only toggles and any shape is
 * dropped, since a shape tap there places a symbol.
 */
export function colourTap(p: Picks, c: number, cellSelected: boolean): Picks {
  if (cellSelected) {
    const colour = p.colour === c ? -1 : c;
    return { colour, shape: -1, symbol: p.symbol >= 0 && colourOf(p.symbol) === colour ? p.symbol : -1 };
  }
  const shape = p.symbol >= 0 ? shapeOf(p.symbol) : p.shape;
  if (p.colour === c) return { colour: -1, shape, symbol: -1 };
  return { colour: c, shape: -1, symbol: shape >= 0 ? symbolOf(c, shape) : -1 };
}
