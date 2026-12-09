// Canvas renderer for the Map: all 36 boxes in the page colour on a slightly lighter grey ground,
// with the current box in white.

import { BOX, CELLS, N, boxOf, colOf, rowOf } from '../core/grid';
import type { Game } from '../game/state';
import { drawSymbol } from './symbols';

export interface DrawOptions {
  currentBox: number;
  compassBox: number;
  /** Cells whose symbols become dots for the current pick (see pickHighlight.ts), or null. */
  dim?: readonly number[] | null;
}

export const COLORS = {
  // The lines between boxes and the border round the board.
  ground: '#282d39',
  // The page colour, as behind the Box view margins: pure black glared against the bright symbols.
  box: '#161a22',
  // The box you're on, picked or not: the most contrast where you're working.
  current: '#ffffff',
  compass: '#ff5fa2',
};

/**
 * A symbol that doesn't match the pick shows as a small dot, the same mark the Box view margins
 * use for a missing symbol: there's something here, and it isn't what you're looking for.
 */
export const DOT = { box: '#4a5266', current: '#c3c8d1', radius: 0.1 };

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

    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      ctx.fillStyle = b === o.currentBox ? COLORS.current : COLORS.box;
      ctx.fillRect(r.x, r.y, r.s, r.s);
    }

    const dim = new Set(o.dim ?? []);
    const pad = detailed ? c * 0.14 : c * 0.06;
    for (let i = 0; i < CELLS; i++) {
      const v = game.board[i];
      if (v < 0) continue;
      const here = boxOf(i) === o.currentBox;
      const { x, y } = this.cellRect(i);
      if (dim.has(i)) {
        ctx.fillStyle = here ? DOT.current : DOT.box;
        ctx.beginPath();
        ctx.arc(x + c / 2, y + c / 2, Math.max(1, c * DOT.radius), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      // No outline anywhere on the Map, the white box included: the owner prefers the plain shapes.
      drawSymbol(ctx, v, x + pad, y + pad, c - 2 * pad, false);
    }

    if (o.compassBox >= 0) this.outline(ctx, this.boxRect(o.compassBox), COLORS.compass, 3, [2, 2], 5);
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
