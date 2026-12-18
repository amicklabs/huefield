import { boxOf, colourOf } from '../core/grid';
import type { BoardCanvas } from './boardCanvas';
import { COLOURS, symbolEl } from './symbols';

const SETTLE = 420;
const FLIGHT = 480;

/** Keep the grid under the finger until the new symbol has settled. */
export async function returnToMap(
  target: HTMLElement,
  cell: number,
  symbol: number,
  map: BoardCanvas,
  showMap: () => void,
) {
  const flight = document.createElement('div');
  flight.className = 'placementFlight';
  flight.setAttribute('aria-hidden', 'true');
  // A touch that starts during the flight must not click the Map on release.
  flight.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  document.body.append(flight);
  try {
    const grid = target.closest<HTMLElement>('.boxGrid')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !grid.animate;
    // A quick correction can land before the previous wrong symbol has bounced away.
    const wrong = grid.querySelector('.bounce');
    wrong?.classList.remove('bounce');
    wrong?.replaceChildren();
    const piece = symbolEl(symbol);
    target.replaceChildren(piece);
    if (reduced) {
      await new Promise((resolve) => setTimeout(resolve, 240));
      showMap();
      return;
    }

    const glints = document.createElement('span');
    glints.className = 'glints';
    target.style.setProperty('--ink', COLOURS[colourOf(symbol)]);
    target.classList.add('placed');
    target.append(glints);
    // Fade only the margins. The grid is still in its original viewport at this point.
    for (const margin of grid.closest('.boxBoard')!.querySelectorAll('.margin')) {
      margin.animate([{ opacity: 1 }, { opacity: 0 }], { delay: SETTLE - 130, duration: 130, fill: 'forwards' });
    }
    await piece.animate([
      { transform: 'scale(.48)', easing: 'ease-out' },
      { transform: 'scale(1.25)', offset: 0.29, easing: 'ease-in-out' },
      { transform: 'scale(.94)', offset: 0.56, easing: 'ease-out' },
      { transform: 'scale(1)', offset: 0.8 },
      { transform: 'scale(1)' },
    ], { duration: SETTLE }).finished;
    target.classList.remove('placed');
    glints.remove();

    // Move the real cells above the Map, leaving the margins and the locator behind.
    const from = grid.getBoundingClientRect();
    const card = document.createElement('div');
    card.className = 'returnBox';
    card.inert = true;
    Object.assign(card.style, {
      left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    });
    flight.append(card);
    card.append(grid);
    showMap();

    const { canvas } = map;
    const board = canvas.getBoundingClientRect();
    const { x, y, s } = map.boxRect(boxOf(cell));
    const dx = board.left + x - from.left;
    const dy = board.top + y - from.top;

    // The close-up has a cream background. Dissolve it into the exact dark tile
    // that will be underneath it, including the new symbol and the faded dots.
    const tile = document.createElement('canvas');
    const dpr = canvas.width / board.width;
    tile.width = tile.height = Math.round(s * dpr);
    tile.getContext('2d')!.drawImage(canvas, x * dpr, y * dpr, s * dpr, s * dpr, 0, 0, tile.width, tile.height);
    card.append(tile);
    tile.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 255, duration: 185, fill: 'both' });
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    await card.animate([
      { transform: 'translate(0, 0) scale(1)' },
      { transform: `translate(${dx}px, ${dy}px) scale(${s / from.width}, ${s / from.height})` },
    ], { duration: FLIGHT, easing: 'cubic-bezier(.42, 0, .16, 1)', fill: 'forwards' }).finished;
  } finally {
    flight.remove();
  }
}
