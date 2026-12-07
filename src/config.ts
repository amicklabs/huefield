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
    /** Charges each tool costs per use. */
    cost: { xray: 1, spotlight: 2, colourFilter: 2, compass: 3 },
  },
  map: {
    /** How many boxes the map marks as the best places to play: those with the most moves. */
    bestBoxes: 3,
  },
  meter: {
    /** Charges the player starts a new puzzle with. */
    startCharges: 3,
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
} as const;

export type ToolId = keyof typeof config.tools.cost;
