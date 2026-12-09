// Canvas renderer for the zoomed-out views: the world map (all 36 boxes)
// and the cross view (one box with its band and stack).

import { BOX, CELLS, N, boxOf, cellAt, colOf, rowOf } from '../core/grid';
import type { Game } from '../game/state';
import type { CrossHighlight } from './crossHighlight';
import { drawSymbol } from './symbols';

export interface DrawOptions {
  /** Which boxes to draw in full; others are drawn as faint placeholders. */
  showBox: (b: number) => boolean;
  currentBox: number;
  ready: Set<number> | null;
  compassBox: number;
  /**
   * Cross view during a box check: every placed copy of the checked symbol in the band and
   * stack gets a ring, and everything else dims apart from the open cells of the checked box.
   */
  highlight?: CrossHighlight | null;
  /** With a highlight: keep only the checked box's open cells bright (cheater mode). Otherwise the whole box stays bright. */
  shadeOpen?: boolean;
  /** Draw a progress bar under each box (map only). */
  progressBars: boolean;
}

export const COLORS = {
  board: '#f3efe6',
  given: '#e0d9c8',
  faint: '#2a3140',
  ready: '#7fdbff',
  dim: 'rgba(18,21,29,0.72)',
  ring: '#ffffff',
  ringEdge: 'rgba(10,12,18,0.85)',
  done: '#f5c542',
  current: '#ffffff',
  bar: '#3a4254',
  barFill: '#7bd88f',
};

export class BoardCanvas {
  readonly canvas = document.createElement('canvas');
  cell = 9;
  gap = 6;
  margin = 8;
  barH = 0;

  constructor(cls: string) {
    this.canvas.className = cls;
  }

  /** Lay out for a given CSS width; returns the CSS height. */
  layout(cssWidth: number, opts: { gap: number; margin: number; barH: number; minCell?: number; zoom?: number }) {
    this.gap = opts.gap;
    this.margin = opts.margin;
    this.barH = opts.barH;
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

  private boxStepY() {
    return this.boxSpan() + this.gap + this.barH;
  }

  size() {
    const w = 2 * this.margin + BOX * this.boxSpan() + (BOX - 1) * this.gap;
    const h = 2 * this.margin + BOX * this.boxStepY() - this.gap;
    return { w, h };
  }

  boxRect(b: number) {
    const br = (b / BOX) | 0;
    const bc = b % BOX;
    return {
      x: this.margin + bc * (this.boxSpan() + this.gap),
      y: this.margin + br * this.boxStepY(),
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
      if (px >= r.x - pad && px < r.x + r.s + pad && py >= r.y - pad && py < r.y + r.s + this.barH + pad) return b;
    }
    return -1;
  }

  draw(game: Game, o: DrawOptions) {
    const ctx = this.canvas.getContext('2d')!;
    const { w, h } = this.size();
    ctx.clearRect(0, 0, w, h);
    const c = this.cell;
    const lines = game.completedLines();
    const detailed = c >= 12;

    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      if (!o.showBox(b)) {
        ctx.fillStyle = COLORS.faint;
        ctx.fillRect(r.x, r.y, r.s, r.s);
        continue;
      }
      ctx.fillStyle = COLORS.board;
      ctx.fillRect(r.x, r.y, r.s, r.s);
    }

    for (let i = 0; i < CELLS; i++) {
      const b = boxOf(i);
      if (!o.showBox(b)) continue;
      const { x, y } = this.cellRect(i);
      const v = game.board[i];
      if (game.isGiven[i]) {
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

    // Completed rows and columns: ticks in the margin.
    ctx.fillStyle = COLORS.barFill;
    for (let k = 0; k < N; k++) {
      if (lines.rows[k]) {
        const { y } = this.cellRect(cellAt(k, 0));
        ctx.fillRect(1, y + 1, this.margin - 3, c - 2);
        ctx.fillRect(w - this.margin + 2, y + 1, this.margin - 3, c - 2);
      }
      if (lines.cols[k]) {
        const { x } = this.cellRect(cellAt(0, k));
        ctx.fillRect(x + 1, 1, c - 2, this.margin - 3);
        ctx.fillRect(x + 1, h - this.margin + 2, c - 2, this.margin - 3);
      }
    }

    if (o.highlight) this.drawHighlight(ctx, game, o.highlight, o.currentBox, o.showBox, !!o.shadeOpen);

    for (let b = 0; b < N; b++) {
      const r = this.boxRect(b);
      const filled = game.boxFilled(b);
      if (o.progressBars) {
        const by = r.y + r.s + 2;
        const bh = Math.max(2, this.barH - 3);
        ctx.fillStyle = COLORS.bar;
        ctx.fillRect(r.x, by, r.s, bh);
        ctx.fillStyle = filled === N ? COLORS.done : COLORS.barFill;
        ctx.fillRect(r.x, by, (r.s * filled) / N, bh);
      }
      if (!o.showBox(b)) continue;
      // The box you're on gets a white ring. A done or best box's own ring is
      // then dashed over the white, so a finished box you stand on still shows gold.
      const here = b === o.currentBox;
      if (here) this.outline(ctx, r, COLORS.current, 3);
      if (filled === N) this.outline(ctx, r, COLORS.done, 3, here ? [7, 4] : []);
      else if (o.ready?.has(b)) this.outline(ctx, r, COLORS.ready, here ? 3 : 2, [4, 3]);
      if (b === o.compassBox) this.outline(ctx, r, '#ff5fa2', 3, [2, 2], 5);
    }
  }

  /**
   * Dim every shown cell except the copies and the checked box, then ring each copy so it can
   * be found without reading its shape. With shadeOpen, only the box's open cells stay bright.
   */
  private drawHighlight(
    ctx: CanvasRenderingContext2D,
    game: Game,
    hl: CrossHighlight,
    box: number,
    showBox: (b: number) => boolean,
    shadeOpen: boolean,
  ) {
    const c = this.cell;
    const copies = new Set(hl.copies);
    const ruled = new Set(hl.ruledOut);
    ctx.fillStyle = COLORS.dim;
    for (let i = 0; i < CELLS; i++) {
      const b = boxOf(i);
      if (!showBox(b) || copies.has(i)) continue;
      if (b === box && (!shadeOpen || (game.board[i] < 0 && !ruled.has(i)))) continue;
      const { x, y } = this.cellRect(i);
      ctx.fillRect(x, y, c, c);
    }
    const radius = Math.max(c * 0.8, 11);
    const width = Math.max(3.5, c * 0.2);
    ctx.save();
    for (const i of hl.copies) {
      const { x, y } = this.cellRect(i);
      ctx.beginPath();
      ctx.arc(x + c / 2, y + c / 2, radius, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.ringEdge;
      ctx.lineWidth = width + 3;
      ctx.stroke();
      ctx.strokeStyle = COLORS.ring;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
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
