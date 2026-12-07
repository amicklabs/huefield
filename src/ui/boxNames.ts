// Names for boxes on the 6x6 map, and the small locator that shows where a box sits.
// The text helpers are pure so they can be tested without a DOM.

import { BOX, N } from '../core/grid';

/** Boxes are numbered 1 to 36 in reading order, as they sit on the map. */
export const boxLabel = (b: number) => `Box ${b + 1}`;

/** Where box b sits on the map, in words: "row 2, column 3 of the map". */
export const boxPlace = (b: number) => `row ${((b / BOX) | 0) + 1}, column ${(b % BOX) + 1} of the map`;

const steps = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Where box `to` lies from box `from`, in box steps: "2 boxes right and 1 up". */
export function boxDirection(from: number, to: number): string {
  const dr = ((to / BOX) | 0) - ((from / BOX) | 0);
  const dc = (to % BOX) - (from % BOX);
  if (!dr && !dc) return 'here';
  const parts: string[] = [];
  if (dc) parts.push(`${steps(Math.abs(dc), 'box', 'boxes')} ${dc > 0 ? 'right' : 'left'}`);
  if (dr) parts.push(`${dc ? Math.abs(dr) : steps(Math.abs(dr), 'box', 'boxes')} ${dr > 0 ? 'down' : 'up'}`);
  return parts.join(' and ');
}

/**
 * A tiny 6x6 map with box b marked, so a label like "Box 8" has a place.
 * Finished boxes show gold and `target`, if given, shows as the compass colour.
 */
export function boxLocator(b: number, done: (box: number) => boolean, target = -1): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 35 35');
  svg.setAttribute('class', 'locator');
  svg.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < N; k++) {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', String((k % BOX) * 6));
    r.setAttribute('y', String(((k / BOX) | 0) * 6));
    r.setAttribute('width', '5');
    r.setAttribute('height', '5');
    r.setAttribute('rx', '1');
    const cls = k === b ? 'here' : k === target ? 'target' : done(k) ? 'done' : '';
    if (cls) r.setAttribute('class', cls);
    svg.append(r);
  }
  return svg;
}
