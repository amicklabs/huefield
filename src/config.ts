// Tuning values for playtesting. Change these without touching game code.

export const config = {
  generator: {
    /**
     * Difficulty: stop removing clues at this share of givens (0 to 1).
     * The singles-only generator bottoms out around 47% (about 610 givens),
     * so anything below that gives the hardest puzzle it can make.
     */
    targetGivenShare: 0.55,
    difficulties: [
      { name: 'Gentle', share: 0.65 },
      { name: 'Standard', share: 0.55 },
      { name: 'Hard', share: 0 },
    ],
  },
  tools: {
    /**
     * Charges each tool costs per use. Checking where a symbol can go inside the open box
     * (tap a missing shape with no cell selected) is free: it is the basic Sudoku move.
     * So is seeing what the selected cell could hold, which is bookkeeping (that retired
     * the X-ray tool). Tools that answer a question about one symbol across the board cost 1;
     * the Compass, which finds where to look, costs 2.
     */
    cost: { spotlight: 1, colourFilter: 1, compass: 2 },
  },
  map: {
    /** How many boxes the map marks as the best places to play: those with the most moves. */
    bestBoxes: 3,
  },
  meter: {
    /**
     * Charges the player starts a new puzzle with: enough to try every tool once
     * (1 + 1 + 2 = 4) with two to spare.
     */
    startCharges: 6,
    /** Most charges the meter holds. */
    maxCharges: 9,
    /** Points needed to earn one charge. Each correct placement earns 1 point. */
    pointsPerCharge: 3,
    /** Extra points per placement for each step of streak beyond streakStart. */
    streakBonusPerStep: 0.25,
    /** Streak length at which the bonus starts. */
    streakStart: 3,
    /** Cap on the per-placement streak bonus. */
    maxStreakBonus: 2,
  },
  /**
   * Small wins between the big celebrations, so a long puzzle pays out from the first
   * handful of moves. Each also adds its bonus points to the meter. A placement that
   * finishes a row, column or box gets that celebration instead of segment and box rewards.
   * Measure changes with `npm run rewards`.
   */
  rewards: {
    /**
     * A 6-cell row or column inside a box fills up, and the player filled at least
     * minPlayerCells of its cells. Lower values celebrate segments that were nearly given.
     */
    segment: { enabled: true, minPlayerCells: 3, bonusPoints: 0.5 },
    /**
     * Share of a box's empty cells (the ones the player has to fill) at which it celebrates.
     * A placement that finishes the box gets the box celebration instead.
     */
    boxMilestones: [0.5, 0.75],
    boxMilestoneBonusPoints: 1,
    /**
     * Placement counts that celebrate: the early ones in placementsAt, so the first win
     * comes within a handful of moves, then every placementsEvery (0 turns that off).
     */
    placementsAt: [5, 10],
    placementsEvery: 25,
    placementsBonusPoints: 0,
  },
} as const;

export type ToolId = keyof typeof config.tools.cost;
