import { describe, expect, it } from 'vitest';
import { SWIPE, boxesToMove, dragOffset, easeOut, releaseVelocity, settleDuration, settleIndex } from '../src/ui/swipePhysics';

const SIZE = 320;

describe('releaseVelocity', () => {
  it('is zero with fewer than two samples', () => {
    expect(releaseVelocity([], 0)).toBe(0);
    expect(releaseVelocity([{ t: 0, p: 10 }], 5)).toBe(0);
  });

  it('measures the recent samples only', () => {
    // Slow for a long time, then fast in the last 100 ms.
    const samples = [
      { t: 0, p: 0 },
      { t: 200, p: 20 },
      { t: 300, p: 220 },
    ];
    expect(releaseVelocity(samples, 300)).toBeCloseTo(2);
  });

  it('keeps the sign of the movement', () => {
    expect(releaseVelocity([{ t: 0, p: 0 }, { t: 50, p: -50 }], 50)).toBeCloseTo(-1);
  });

  it('is zero when the finger stopped before letting go', () => {
    const samples = [{ t: 0, p: 0 }, { t: 50, p: 100 }];
    expect(releaseVelocity(samples, 50 + SWIPE.stillAfter + 1)).toBe(0);
  });
});

describe('boxesToMove', () => {
  it('springs back from a small, slow drag', () => {
    expect(boxesToMove(-40, 0, SIZE)).toBe(0);
    expect(boxesToMove(60, 0.1, SIZE)).toBe(0);
  });

  it('moves one box past halfway, even when slow', () => {
    expect(boxesToMove(-SIZE / 2 - 1, 0, SIZE)).toBe(1);
    expect(boxesToMove(SIZE / 2 + 1, 0, SIZE)).toBe(-1);
  });

  it('moves one box for a short swipe with some speed', () => {
    // Finger left: the next box (right or below) comes in.
    expect(boxesToMove(-50, -0.4, SIZE)).toBe(1);
    expect(boxesToMove(50, 0.4, SIZE)).toBe(-1);
    expect(boxesToMove(-50, -(SWIPE.flickVelocity - 0.01), SIZE)).toBe(1);
  });

  it('carries a flick on for more boxes, up to the most allowed', () => {
    expect(boxesToMove(-80, -SWIPE.flickVelocity, SIZE)).toBe(2);
    expect(boxesToMove(80, 2 * SWIPE.flickVelocity, SIZE)).toBe(-3);
    expect(boxesToMove(-80, -50, SIZE)).toBe(SWIPE.maxBoxes);
  });

  it('springs back when flung back against the drag', () => {
    expect(boxesToMove(-200, 1, SIZE)).toBe(0);
  });

  it('does nothing with no offset and no speed', () => {
    expect(boxesToMove(0, 0, SIZE)).toBe(0);
  });
});

describe('settleIndex', () => {
  it('moves within the board', () => {
    expect(settleIndex(2, -60, -0.5, SIZE)).toBe(3);
    expect(settleIndex(2, -60, -3.5, SIZE)).toBe(5);
  });

  it('holds at the board edge', () => {
    expect(settleIndex(5, -60, -0.5, SIZE)).toBe(5);
    expect(settleIndex(0, 60, 5, SIZE)).toBe(0);
    expect(settleIndex(4, -60, -5, SIZE)).toBe(5);
  });
});

describe('dragOffset', () => {
  it('follows the finger towards a neighbour, up to one box', () => {
    expect(dragOffset(-100, SIZE, true, true)).toBe(-100);
    expect(dragOffset(500, SIZE, true, false)).toBe(SIZE);
  });

  it('resists at the board edge and never reaches a whole box', () => {
    const a = dragOffset(100, SIZE, false, true);
    const b = dragOffset(400, SIZE, false, true);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(50);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(SIZE / 2);
    expect(dragOffset(-100, SIZE, true, false)).toBeCloseTo(-a);
  });
});

describe('settleDuration', () => {
  it('is zero with nowhere to go', () => {
    expect(settleDuration(0, 1, 1)).toBe(0);
  });

  it('matches the curve to the release speed within bounds', () => {
    expect(settleDuration(200, 2.5, 1)).toBe(240);
    expect(settleDuration(200, 50, 1)).toBe(SWIPE.settleMin);
    expect(settleDuration(200, 0, 1)).toBe(SWIPE.settleMax);
  });

  it('allows longer for more boxes', () => {
    expect(settleDuration(900, 0.5, 3)).toBe(SWIPE.settleMax + 2 * SWIPE.settlePerBox);
  });
});

describe('easeOut', () => {
  it('runs from 0 to 1 and clamps', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(2)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });
});
