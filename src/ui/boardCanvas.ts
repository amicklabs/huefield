// Canvas renderer for the zoomed-out views: the world map (all 36 boxes)
// and the cross view (one box with its band and stack).

import { BOX, CELLS, N, boxOf, colOf, rowOf } from '../core/grid';
import type { Game } from '../game/state';
import { drawSymbol } from './symbols';

export interface DrawOptions {
  /** Which boxes to draw in full; others are drawn as faint placeholders. */
  showBox: (b: number) => boolean;
  currentBox: number;
  compassBox: number;
  /** Cells to dim for the current pick (see pickHighlight.ts), or null. */
  dim?: readonly number[] | null;
  /** Matching cells: their backgrounds dim like the rest and only the symbol stays bright. */
  lit?: readonly number[] | null;
  /**
   * The Map's look: the current box is white and every other box one flat dark grey, with no
   * given shading, instead of a white outline round the current box.
   */
  greyOthers?: boolean;
}

export const COLORS = {
  board: '#f3efe6',
  given: '#e0d9c8',
  faint: '#2a3140',
  // Strong enough that only the picked symbols read; the dimmed ones recede to dark shapes.
  dim: 'rgba(18,21,29,0.88)',
  // The Map's current box dims less, so it's still findable while a pick is showing.
  dimHere: 'rgba(18,21,29,0.7)',
  current: '#ffffff',
  // Other boxes on the Map: a dark grey just lighter than the page, so the gaps between boxes
  // still show as lines, with every symbol colour readable on it (purple is the weakest, ~2:1).
  away: '#282d39',
  // The Map's other boxes dim towards their own grey, so the symbols recede but the boxes still
  // stand apart from the page.
  dimAway: 'rgba(40,45,57,0.93)',
};

export class BoardCanvas {
  readonly canvas = document.createElement('canvas');
  cell = 9;
  gap = 6;
  margin = 8;

  constructor(cls: string) {
    this.canvas.className = cls;
  }

  /** Lay out for a given CSS width; returns the CSS height. */
  layout(cssWidth: number, opts: { gap: number; margin: number; minCell?: number; zoom?: number }) {
    this.gap = opts.gap;
    this.margin = opts.margin;
    const fit = Math.floor((cssWidth - 2 * opts.margin - (BOX - 1) * opts.gap) / N);
    this.cell = Math.max(opts.minCell ?? 4, fit) * (opts.zoom ?? 1);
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
    ctx.clearRect(0, 0, w, h);
    const c = this.cell;
    const detailed = c >= 12;

    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      if (!o.showBox(b)) {
        ctx.fillStyle = COLORS.faint;
        ctx.fillRect(r.x, r.y, r.s, r.s);
        continue;
      }
      ctx.fillStyle = !o.greyOthers ? COLORS.board : b === o.currentBox ? COLORS.current : COLORS.away;
      ctx.fillRect(r.x, r.y, r.s, r.s);
    }

    for (let i = 0; i < CELLS; i++) {
      const b = boxOf(i);
      if (!o.showBox(b)) continue;
      const { x, y } = this.cellRect(i);
      const v = game.board[i];
      // The Map draws givens and placed symbols alike.
      if (game.isGiven[i] && !o.greyOthers) {
        ctx.fillStyle = COLORS.given;
        ctx.fillRect(x, y, c, c);
      }
      if (v >= 0) {
        const pad = detailed ? c * 0.14 : c * 0.06;
        drawSymbol(ctx, v, x + pad, y + pad, c - 2 * pad, detailed);
      }
    }

    // Cell grid lines once zoomed in.
    if (detailed) {
      ctx.strokeStyle = 'rgba(40,46,60,0.18)';
      ctx.lineWidth = 1;
      for (let b = 0; b < N; b++) {
        if (!o.showBox(b)) continue;
        const r = this.boxRect(b);
        ctx.beginPath();
        for (let k = 1; k < BOX; k++) {
          ctx.moveTo(r.x + k * c + 0.5, r.y);
          ctx.lineTo(r.x + k * c + 0.5, r.y + r.s);
          ctx.moveTo(r.x, r.y + k * c + 0.5);
          ctx.lineTo(r.x + r.s, r.y + k * c + 0.5);
        }
        ctx.stroke();
      }
    }

    if (o.dim) {
      for (const i of [...o.dim, ...(o.lit ?? [])]) {
        const { x, y } = this.cellRect(i);
        ctx.fillStyle = !o.greyOthers ? COLORS.dim : boxOf(i) === o.currentBox ? COLORS.dimHere : COLORS.dimAway;
        ctx.fillRect(x, y, c, c);
      }
      for (const i of o.lit ?? []) {
        const { x, y } = this.cellRect(i);
        const pad = detailed ? c * 0.14 : c * 0.06;
        drawSymbol(ctx, game.board[i], x + pad, y + pad, c - 2 * pad, detailed);
      }
    }

    for (let b = 0; b < N; b++) {
      if (!o.showBox(b)) continue;
      const r = this.boxRect(b);
      // In the Cross view the box you're on gets a white ring; the Map greys the others instead.
      if (b === o.currentBox && !o.greyOthers) this.outline(ctx, r, COLORS.current, 3);
      if (b === o.compassBox) this.outline(ctx, r, '#ff5fa2', 3, [2, 2], 5);
    }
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
