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
  map: {
    /** How many boxes count as the best places to play (those with the most moves); the sure-move line points to the nearest. */
    bestBoxes: 3,
  },
  streak: {
    /**
     * The quiet streak counter in the top bar: one pip per correct placement in a row, up to
     * this many, and they stay full past it. A wrong placement empties them. It feeds nothing.
     */
    pips: 5,
  },
  /**
   * Small wins between the big celebrations, so a long puzzle pays out from the first
   * handful of moves. A placement that finishes a row, column or box gets that celebration
   * instead of segment and box rewards.
   * Measure changes with `npm run rewards`.
   */
  rewards: {
    /**
     * A 6-cell row or column inside a box fills up, and the player filled at least
     * minPlayerCells of its cells. Lower values celebrate segments that were nearly given.
     */
    segment: { enabled: true, minPlayerCells: 3 },
    /**
     * Share of a box's empty cells (the ones the player has to fill) at which it celebrates.
     * A placement that finishes the box gets the box celebration instead.
     */
    boxMilestones: [0.5, 0.75],
    /**
     * Placement counts that celebrate: the early ones in placementsAt, so the first win
     * comes within a handful of moves, then every placementsEvery (0 turns that off).
     */
    placementsAt: [5, 10],
    placementsEvery: 25,
  },
} as const;
