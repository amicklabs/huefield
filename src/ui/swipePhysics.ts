// The arithmetic behind dragging the box grid: when a touch becomes a drag, how fast the finger
// was going when it let go, how many boxes that release travels, how the board edge resists
// and how long the grid takes to settle. No DOM here, so it can be tested on its own.
//
// Offsets and velocities are along the locked axis, in CSS px and px/ms. A positive offset means
// the finger moved right or down, which pulls the previous box (left or above) into view.

export const SWIPE = {
  /** Movement (px) before a touch becomes a drag. Below it, the touch is a tap. */
  dragSlop: 12,
  /** Release speed (px/ms) in the drag's direction that moves one box, however short the drag. */
  swipeVelocity: 0.25,
  /** Release speed (px/ms) for each box a flick travels: 1.6 moves two boxes, 3.2 moves three. */
  flickVelocity: 1.6,
  /** The most boxes one flick can travel. */
  maxBoxes: 3,
  /** Finger samples (ms) used to measure the release speed. */
  velocityWindow: 100,
  /** A finger held still this long (ms) before letting go has no speed. */
  stillAfter: 80,
  /** How stiff the board edge is: lower gives less. */
  rubber: 0.55,
  /** Settle animation bounds (ms). A move of n boxes may take up to settleMax + settlePerBox * (n - 1). */
  settleMin: 180,
  settleMax: 340,
  settlePerBox: 120,
} as const;

export interface Sample {
  /** Time in ms. */
  t: number;
  /** Finger position along the axis, in px. */
  p: number;
}

/** The finger's speed at release, from its recent samples. Zero if it had stopped. */
export function releaseVelocity(samples: readonly Sample[], now: number): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  if (now - last.t > SWIPE.stillAfter) return 0;
  // The oldest sample inside the window, or the one just before it so there are always two.
  let k = samples.length - 2;
  while (k > 0 && last.t - samples[k - 1].t <= SWIPE.velocityWindow) k--;
  const first = samples[k];
  const dt = last.t - first.t;
  return dt > 0 ? (last.p - first.p) / dt : 0;
}

/**
 * How many boxes a release moves, signed in box order (+1 is the next box right or down).
 * A drag released fast enough in its own direction, or past halfway, moves one box; a flick
 * moves more; anything else springs back. A release flung back against the drag springs back.
 */
export function boxesToMove(offset: number, velocity: number, size: number): number {
  const dir = Math.sign(offset) || Math.sign(velocity);
  if (!dir) return 0;
  const along = velocity * dir;
  if (along <= -SWIPE.swipeVelocity) return 0;
  let n = 0;
  if (along >= SWIPE.flickVelocity) n = Math.min(SWIPE.maxBoxes, 1 + Math.floor(along / SWIPE.flickVelocity));
  else if (along >= SWIPE.swipeVelocity || Math.abs(offset) >= size / 2) n = 1;
  return n ? -dir * n : 0;
}

/** The box index (0 to count - 1 along the axis) a release settles on, held at the board edge. */
export function settleIndex(index: number, offset: number, velocity: number, size: number, count = 6): number {
  const to = index + boxesToMove(offset, velocity, size);
  return Math.max(0, Math.min(count - 1, to));
}

/**
 * Where the grid is drawn for a finger offset. Towards a missing neighbour (the board edge)
 * it gives less and less, never past the edge by more than a fraction of a box; elsewhere it
 * follows the finger, up to one whole box.
 */
export function dragOffset(offset: number, size: number, hasPrev: boolean, hasNext: boolean): number {
  const open = offset > 0 ? hasPrev : hasNext;
  if (open) return Math.max(-size, Math.min(size, offset));
  const over = Math.abs(offset);
  return Math.sign(offset) * (1 - 1 / ((over * SWIPE.rubber) / size + 1)) * size;
}

/**
 * How long (ms) the grid takes to glide `distance` px to rest after a release at `velocity`.
 * The ease-out curve starts at three times its average speed, so this matches the curve's
 * starting speed to the finger's, within bounds that grow with the number of boxes travelled.
 */
export function settleDuration(distance: number, velocity: number, boxes: number): number {
  const d = Math.abs(distance);
  if (d < 0.5) return 0;
  const max = SWIPE.settleMax + SWIPE.settlePerBox * Math.max(0, Math.abs(boxes) - 1);
  const v = Math.abs(velocity);
  const t = v > 0 ? (3 * d) / v : max;
  return Math.max(SWIPE.settleMin, Math.min(max, t));
}

/** Ease-out cubic: fast at the start, coming gently to rest. */
export const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
