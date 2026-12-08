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
  /**
   * The tool economy, one profile per mode. Normal play uses the stricter costs: the game
   * is meant to be handed over slightly too hard rather than slightly too easy. Cheater
   * mode uses the cheap ones, so every tool can be shown at once. Swap the two (or edit
   * either) to change how generous the game is.
   *
   * Checking where a symbol can go inside the open box (cheater mode) and seeing what the
   * selected cell could hold (cheater mode) are free. The Compass, which finds where to
   * look, costs the most.
   */
  economy: {
    normal: {
      /** Charges a new puzzle starts with. */
      startCharges: 3,
      /** Charges each tool costs per use. */
      cost: { spotlight: 2, colourFilter: 2, compass: 3 },
    },
    cheater: {
      /** Enough to try every tool once (1 + 1 + 2 = 4) with two to spare. */
      startCharges: 6,
      cost: { spotlight: 1, colourFilter: 1, compass: 2 },
    },
  },
  map: {
    /** How many boxes the map marks as the best places to play: those with the most moves. */
    bestBoxes: 3,
  },
  meter: {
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

export type Profile = keyof typeof config.economy;
export type ToolId = keyof typeof config.economy.normal.cost;
