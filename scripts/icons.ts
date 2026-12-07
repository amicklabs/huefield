// Renders the PNG app icons from public/icons/icon.svg: `npx tsx scripts/icons.ts`.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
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
