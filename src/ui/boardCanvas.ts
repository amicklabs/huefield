// Canvas renderer for the Map: all 36 boxes in the page colour on a slightly lighter grey ground.
// The current box isn't marked: on the Map the player scans for the next box to work, and a white
// box made yellow hard to see. The Box view's locator shows where you are.

import { BOX, CELLS, N, boxOf, boxOrigin, colOf, rowOf } from '../core/grid';
import type { Game } from '../game/state';
import type { MapLines } from './mapLines';
import { drawSymbol } from './symbols';

export interface DrawOptions {
  compassBox: number;
  /** Cells whose symbols become dots for the current pick (see pickHighlight.ts), or null. */
  dim?: readonly number[] | null;
  crossings?: { lines: MapLines; colour: string };
}

export const COLORS = {
  // The lines between boxes and the border round the board.
  ground: '#282d39',
  // The page colour, as behind the Box view margins: pure black glared against the bright symbols.
  box: '#161a22',
  compass: '#ff5fa2',
};

/**
 * A symbol that doesn't match the pick shows as a small dot, the same mark the Box view margins
 * use for a missing symbol: there's something here, and it isn't what you're looking for.
 */
export const DOT = { colour: '#4a5266', radius: 0.1 };

export class BoardCanvas {
  readonly canvas = document.createElement('canvas');
  cell = 9;
  gap = 6;
  margin = 8;

  constructor(cls: string) {
    this.canvas.className = cls;
  }

  /** Lay out for a given CSS width; returns the CSS height. */
  layout(cssWidth: number, opts: { gap: number; margin: number }) {
    this.gap = opts.gap;
    this.margin = opts.margin;
    this.cell = Math.max(4, Math.floor((cssWidth - 2 * opts.margin - (BOX - 1) * opts.gap) / N));
    const size = this.size();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(size.w * dpr);
    this.canvas.height = Math.round(size.h * dpr);
    this.canvas.style.width = `${size.w}px`;
    this.canvas.style.height = `${size.h}px`;
    this.canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    return size;
  }

  private boxSpan() {
    return BOX * this.cell;
  }

  size() {
    const w = 2 * this.margin + BOX * this.boxSpan() + (BOX - 1) * this.gap;
    return { w, h: w };
  }

  boxRect(b: number) {
    const br = (b / BOX) | 0;
    const bc = b % BOX;
    return {
      x: this.margin + bc * (this.boxSpan() + this.gap),
      y: this.margin + br * (this.boxSpan() + this.gap),
      s: this.boxSpan(),
    };
  }

  cellRect(i: number) {
    const b = boxOf(i);
    const { x, y } = this.boxRect(b);
    return { x: x + (colOf(i) % BOX) * this.cell, y: y + (rowOf(i) % BOX) * this.cell, s: this.cell };
  }

  /** Box under a point in CSS pixels, or -1. */
  boxAt(px: number, py: number): number {
    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      const pad = this.gap / 2;
      if (px >= r.x - pad && px < r.x + r.s + pad && py >= r.y - pad && py < r.y + r.s + pad) return b;
    }
    return -1;
  }

  draw(game: Game, o: DrawOptions) {
    const ctx = this.canvas.getContext('2d')!;
    const { w, h } = this.size();
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, 0, w, h);
    const c = this.cell;
    const detailed = c >= 12;

    const { crossings } = o;
    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      ctx.fillStyle = COLORS.box;
      ctx.fillRect(r.x, r.y, r.s, r.s);
      if (crossings && !crossings.lines.boxes.has(b)) {
        this.crossBox(ctx, b, crossings.lines, crossings.colour);
      }
    }

    const dim = new Set(o.dim ?? []);
    const pad = detailed ? c * 0.14 : c * 0.06;
    for (let i = 0; i < CELLS; i++) {
      const v = game.board[i];
      if (v < 0) continue;
      const { x, y } = this.cellRect(i);
      if (dim.has(i)) {
        const crossed = crossings && !crossings.lines.boxes.has(boxOf(i)) &&
          (crossings.lines.rows.has(rowOf(i)) || crossings.lines.cols.has(colOf(i)));
        ctx.fillStyle = crossed ? crossings.colour : DOT.colour;
        ctx.beginPath();
        ctx.arc(x + c / 2, y + c / 2, Math.max(1, c * DOT.radius), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      // No outlines on the Map: the owner prefers the plain shapes.
      drawSymbol(ctx, v, x + pad, y + pad, c - 2 * pad, false);
    }

    if (o.compassBox >= 0) this.outline(ctx, this.boxRect(o.compassBox), COLORS.compass, 3, [2, 2], 5);
  }

  private crossBox(ctx: CanvasRenderingContext2D, b: number, lines: MapLines, colour: string) {
    const { x, y, s } = this.boxRect(b);
    const origin = boxOrigin(b);
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = this.cell * 0.12;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    for (let k = 0; k < BOX; k++) {
      const offset = (k + 0.5) * this.cell;
      if (lines.rows.has(rowOf(origin) + k)) {
        ctx.moveTo(x, y + offset);
        ctx.lineTo(x + s, y + offset);
      }
      if (lines.cols.has(colOf(origin) + k)) {
        ctx.moveTo(x + offset, y);
        ctx.lineTo(x + offset, y + s);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Fade a separate layer so the phone only paints the board once. */
  trace(cell: number, colour: string) {
    const { x, y, s } = this.cellRect(cell);
    const { w } = this.size();
    const end = w - this.margin;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(w));
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('moveTrace');
    const d = `M${this.margin} ${y + s / 2}H${x}M${x + s} ${y + s / 2}H${end}` +
      `M${x + s / 2} ${this.margin}V${y}M${x + s / 2} ${y + s}V${end}`;
    for (const [width, opacity] of [[0.6, 0.22], [0.15, 0.85]]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('stroke', colour);
      path.setAttribute('stroke-width', String(s * width));
      path.setAttribute('opacity', String(opacity));
      svg.append(path);
    }
    return svg;
  }

  private outline(
    ctx: CanvasRenderingContext2D,
    r: { x: number; y: number; s: number },
    color: string,
    width: number,
    dash: number[] = [],
    inset = 1.5,
  ) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.strokeRect(r.x - inset, r.y - inset, r.s + 2 * inset, r.s + 2 * inset);
    ctx.restore();
  }
}
