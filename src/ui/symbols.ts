// The 36 symbols: 6 colours (from src/palette.ts) x 6 shapes. One set of SVG paths
// (in a 100x100 box) drives both the DOM and the canvas views.

import { colourOf, shapeOf } from '../core/grid';
import { COLOURS, COLOUR_NAMES } from '../palette';

export { COLOURS, COLOUR_NAMES };
export const SHAPE_NAMES = ['circle', 'square', 'triangle', 'diamond', 'star', 'cross'];

function star(): string {
  const pts: string[] = [];
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 19 : 47;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)} ${(53 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

export const SHAPE_PATHS = [
  'M50 10A40 40 0 1 1 49.99 10Z',
  'M14 14H86V86H14Z',
  'M50 8L93 86H7Z',
  'M50 4L96 50L50 96L4 50Z',
  star(),
  'M37 8H63V37H92V63H63V92H37V63H8V37H37Z',
];

export const symbolName = (s: number) => `${COLOUR_NAMES[colourOf(s)]} ${SHAPE_NAMES[shapeOf(s)]}`;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An inline SVG of symbol s, or of a shape in a neutral colour when colour is -1. */
export function symbolSvg(shape: number, colour: number, cls = 'sym'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', SHAPE_PATHS[shape]);
  path.setAttribute('fill', colour < 0 ? 'currentColor' : COLOURS[colour]);
  svg.appendChild(path);
  return svg;
}

export const symbolEl = (s: number, cls?: string) => symbolSvg(shapeOf(s), colourOf(s), cls);

/**
 * A paint-chip swatch: a short rounded bar of one colour. Used wherever a colour alone is
 * meant, so it never reads as one of the six shapes (a filled circle would read as "circle").
 */
export function colourSwatch(colour: number, cls = 'swatch'): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = cls;
  el.style.background = COLOURS[colour];
  el.setAttribute('aria-hidden', 'true');
  return el;
}

let paths: Path2D[] | null = null;
const path2d = () => (paths ??= SHAPE_PATHS.map((d) => new Path2D(d)));

/** Draw symbol s centred in a square at (x, y) of side `size`. */
export function drawSymbol(ctx: CanvasRenderingContext2D, s: number, x: number, y: number, size: number, outline = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  const p = path2d()[shapeOf(s)];
  ctx.fillStyle = COLOURS[colourOf(s)];
  ctx.fill(p);
  if (outline) {
    ctx.lineWidth = Math.max(6, 100 / size);
    ctx.strokeStyle = 'rgba(20,24,32,0.85)';
    ctx.lineJoin = 'round';
    ctx.stroke(p);
  }
  ctx.restore();
}
