// Writes public/icons/icon.svg from the palette and renders the PNG app icons from it:
// `npx tsx scripts/icons.ts`. Run it after changing src/palette.ts.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PALETTE } from '../src/palette';

const hex = (name: string) => PALETTE.find((c) => c.name === name)!.hex;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#161a22"/>
  <g stroke="#0a0c12" stroke-width="10" stroke-linejoin="round">
    <circle cx="168" cy="168" r="78" fill="${hex('red')}"/>
    <path d="M266 90h156v156H266z" fill="${hex('blue')}"/>
    <path d="M168 264l86 156H82z" fill="${hex('yellow')}"/>
    <path d="M344 258l86 86-86 86-86-86z" fill="${hex('green')}"/>
  </g>
</svg>
`;
writeFileSync('public/icons/icon.svg', svg);
const browser = await chromium.launch();
const page = await browser.newPage();
const shots: [string, number, boolean][] = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, true],
  ['icon-maskable-512.png', 512, true],
];
for (const [name, size, fullBleed] of shots) {
  await page.setViewportSize({ width: size, height: size });
  // Maskable and Apple icons get a full-bleed background with the art inside the safe zone.
  const inner = fullBleed ? `<div style="width:80%;height:80%">${svg.replace('rx="96"', 'rx="0"')}</div>` : svg;
  await page.setContent(
    `<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${fullBleed ? '#161a22' : 'transparent'}">${inner}</body>`,
  );
  await page.addStyleTag({ content: 'svg{width:100%;height:100%;display:block}' });
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: !fullBleed });
}
await browser.close();
