// Player settings: cheater mode, hints and colour names. Saved apart from the game, so
// existing saves load unchanged. Pure apart from the storage passed in, so it can be tested
// without a DOM.

export interface Settings {
  /**
   * Shows the help that reasons for the player: what the selected cell could be, the picker
   * limited to that cell, sure-move counts and the Compass.
   */
  cheater: boolean;
  /** The hint line, explanatory banner text and other instructional text. */
  hints: boolean;
  /** Names under the colour chips. */
  colourNames: boolean;
}

export const SETTINGS_KEY = 'huefield:settings';

/** Everything off: the game as the player it's built for should get it. */
export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({ cheater: false, hints: false, colourNames: false });

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Saved settings over the defaults. Missing, unreadable or wrongly typed values fall back. */
export function loadSettings(store: Store | null | undefined): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  try {
    const raw = store?.getItem(SETTINGS_KEY);
    if (!raw) return out;
    const saved = JSON.parse(raw) as Record<string, unknown> | null;
    if (!saved || typeof saved !== 'object') return out;
    for (const k of Object.keys(out) as (keyof Settings)[]) if (typeof saved[k] === 'boolean') out[k] = saved[k];
  } catch {
    /* storage unavailable or corrupt: defaults */
  }
  return out;
}

export function saveSettings(store: Store | null | undefined, s: Settings): void {
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: settings last for this visit only */
  }
}

/**
 * What the game shows, worked out from the settings in one place. Bookkeeping (gathering
 * facts already on the board) is always on. Reasoning (deciding where something must go)
 * needs cheater mode.
 */
export interface Help {
  /** With a cell selected: everything its full board row and board column still need. */
  needLines: boolean;
  /**
   * With no cell selected: a picked colour lights the shapes the box is missing, and tapping
   * one greys the empty cells where it can't go.
   */
  boxCheck: boolean;
  /** Filter: the board shows only the picked colour's pieces. */
  filter: boolean;
  /** "Could be" above the picker and the "This cell could be" panel. */
  cellCould: boolean;
  /** The selected cell's possibilities ringed in the board row and column lists. */
  ringNeeds: boolean;
  /** With a cell selected: shapes lit by what that cell could be, the rest disabled. */
  pickerLimits: boolean;
  /** Sure-move count, "not solvable yet" and "try Box N". */
  sureMoves: boolean;
  /** Compass: points to the nearest box holding a sure move. */
  compass: boolean;
  /** Hint line, banner text and other instructions. */
  hints: boolean;
  /** Names under the colour chips. */
  colourNames: boolean;
}

export function helpFor(s: Settings): Help {
  return {
    needLines: true,
    boxCheck: true,
    filter: true,
    cellCould: s.cheater,
    ringNeeds: s.cheater,
    pickerLimits: s.cheater,
    sureMoves: s.cheater,
    compass: s.cheater,
    hints: s.hints,
    colourNames: s.colourNames,
  };
}

export type ToolId = 'compass' | 'filter';

/** The tool buttons under the box, in order. There is nothing to buy: each one is free. */
export function toolsFor(help: Pick<Help, 'compass' | 'filter'>): ToolId[] {
  const out: ToolId[] = [];
  if (help.compass) out.push('compass');
  if (help.filter) out.push('filter');
  return out;
}
