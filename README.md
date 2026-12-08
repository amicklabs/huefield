# Hue Field

Hue Field is a 36x36 Sudoku for phones. The 36 symbols are every pairing of 6 colours and 6 shapes, so each choice splits into "which colour?" and "which shape?". The game does the bookkeeping that makes a grid this size miserable on paper and leaves the deductions to the player. The full design is in [docs/design.md](docs/design.md).

This is the first playable prototype. It runs entirely in the browser with no backend.

## Running it

You need a current Node release (built and tested on Node 26).

```sh
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # type-check and build to dist/
npm run preview    # serve the built app, with the service worker
npm test           # vitest: grid, solver, generator and game rules
npm run bench      # generator speed and givens share in Node: npm run bench -- 20 0
npm run rewards    # how soon and how often rewards come: npm run rewards -- 5 0.55
npm run screenshots  # after a build: phone-size screenshots of each view into docs/screenshots/
npm run check:swipe  # after a build: swipes between boxes with real touch events, headless
```

The service worker only registers in the production build, so test offline play and installing with `npm run build && npm run preview`.

## What's implemented

**Settings and cheater mode.** The menu button opens a settings sheet with three switches, all off by default, and the New puzzle button. The game is meant to be handed over slightly too hard rather than slightly too easy, with as few words on screen as possible.

- **Cheater mode** turns on the help that answers for the player: the "Could be" line and "This cell could be" panel, ringed possibilities in the needs lists, the picker limited to what the selected cell could be, and the sure-move line with its "Try Box N" pointer. It also switches to the cheap tool costs. With it off, a selected cell takes any colour and shape and a wrong placement bounces. The box check below works in both modes.
- **Show hints** turns on the hint line, the text in tool banners, the cross view note and longer toasts. With it off, the needs lists are headed "Row 7" and "Col 33", each with a small board icon marking the line.
- **Colour names** shows the names under the colour chips.

These stay in both modes: the needs lists for the selected cell's board row and column, the margins, the paint-chip colour buttons, rewards and the tools. The bottom tabs are icons, with labels for screen readers. Settings save to localStorage under their own key, so game saves load unchanged.

The sections below describe everything with cheater mode and hints on.

**Rules and symbols.** Classic Sudoku on 36 rows, 36 columns and 36 boxes of 6x6. The colours are six distinct hues with everyday names: red, orange, yellow, green, blue and purple. They were tuned together so every pair stays apart under simulated deuteranopia and protanopia, and a test checks it. Shapes are circle, square, triangle, diamond, star and cross, drawn with a dark outline so yellow stays visible on the light board. Wherever a colour stands alone, such as the colour buttons and the Colour filter banner, it shows as a short rounded bar (a paint chip) rather than a dot, so it never reads as a circle. The colour buttons also carry the colour's name.

**Generator.** It builds a full grid from the pattern `cell(r,c) = (6(r mod 6) + floor(r/6) + c) mod 36`, then relabels symbols, permutes rows within bands, permutes bands, does the same for columns and may transpose. It then removes clues in a seeded random order and keeps each removal only if a solver that knows nothing but naked and hidden singles can still finish. That guarantees a unique solution and at least one single at every step. Generation runs in a Web Worker. The same seed always gives the same puzzle.

Measured on this machine at the hardest setting (no givens target), over 20 seeds in Node: 47.1% givens on average (611 of 1,296, range 46.6% to 47.9%), in about 0.5 s per puzzle. In headless Chromium the worker took 0.41 to 0.47 s per puzzle. At the default 55% target a puzzle takes about 40 ms. Every remaining given is needed: removing any one breaks the singles solve.

**Box check (free, both modes).** In the box close-up with no cell selected, picking a colour lights the shapes of that colour the box still needs: their icons show in the picked colour and the rest stay grey. The buttons themselves don't change. Tapping through the six colours gives the box's full list. Tapping a lit shape checks it: every empty cell in the box whose full row or column already has it turns grey, and the cells where it could go stay as they are. The checked shape keeps the same white ring as the picked colour. Tapping it again, tapping the colour again or tapping any cell leaves the check. With a cell selected, a shape tap places the symbol instead. With hints on, a banner names the checked symbol and the hint line says what a shape tap will do.

**Narrowing tools.** Costs come from one of two profiles in `src/config.ts`. Normal play starts a puzzle with 3 charges, and Spotlight and Colour filter cost 2 each, the Compass 3. Cheater mode starts with 6 and costs 1, 1 and 2, so each tool can be tried at once. Switching modes changes the costs straight away and keeps the charges. Seeing what the selected cell could hold is free in cheater mode (see Box close-up), which retired the X-ray tool. Spotlight shades every cell on the whole board where a chosen symbol can't go, in all three views. Colour filter shows only the placed symbols of one colour. Compass points to the nearest box holding a single, including boxes the map doesn't mark, and says how many moves wait there and how far away it is. Each correct placement earns a point, a streak earns bonus points, and every 3 points is a charge. A wrong placement bounces back and resets the streak, with no other penalty.

**World map.** All 36 boxes with a progress bar each, dashed outlines on the 3 boxes with the most moves findable by scanning (ties go to the fuller box), gold outlines on finished boxes and green ticks on finished rows and columns. The box you're on has a white ring; if it is finished or marked, its own ring shows dashed over the white. Below it are counts, including the moves available now, and the collection: a symbol is collected once all 36 copies are placed. Tap a box to open it.

**Cross view.** The chosen box with its full band and stack, the 11 boxes that constrain it. It zooms 1x to 3x with buttons and pans by dragging. Tap a box to centre on it and tap again to open it.

**Box close-up.** The 6x6 box at full size with the colour then shape picker. Boxes are numbered 1 to 36 in reading order, and a small 6x6 locator beside the name shows where the box sits on the map, with finished boxes in gold and a Compass target in pink. The margins show, for every row and column of the box, a small 6x6 matrix of the symbols already used elsewhere along that full line (colour by row, shape by column). A line under the box name counts the box's sure moves (cells a naked or hidden single fills) without saying where; with none, it names the nearest box the map marks and takes you there. With a cell selected, the line above the picker shows what that cell could be: the symbols its board row and board column both need that the box doesn't have yet. The picker agrees: colours with none of them are dimmed, and only those shapes are lit and tappable. Below the picker, "This cell could be" shows them large and says whether the cell is solvable now. With several possibilities and no single, it says the cell isn't solvable yet and points to the box's other sure moves or to a box that has one. With a hidden single, it names the unit where one of them has no other place, but not which symbol. Under that, "Board row" and "Board column" list everything those full 36-cell lines still need, with the cell's possibilities ringed. Its row and column margins are outlined. Picking a colour fades the other colours in the margins and in these lists. Swipe anywhere on the box name, margins or grid, or use the arrow buttons (or arrow keys), to move to a neighbouring box.

**Celebrations.** Finishing a box, row or column shows a burst; one placement that finishes several at once is a combo with a bigger one. Finishing the puzzle gets the biggest. Smaller wins come between them as a gold note at the top of the screen: a 6-cell row or column inside a box that the player filled at least 3 cells of, a box reaching half and three quarters of its empty cells, and the 5th, 10th and every 25th correct placement. Segments and box milestones also add a little to the meter. `npm run rewards` measures how often they come: on five Standard seeds the first reward came after 5 placements instead of 191, with 12.6 rewards in the first 100 placements instead of none.

**Platform.** TypeScript and Vite, no framework. It is a PWA with a web manifest, PNG and maskable icons, a service worker that precaches the build for offline play, standalone display, safe-area padding and no double-tap zoom. Touch targets are at least 44 px. Progress saves to localStorage after every move.

## Tuning

`src/config.ts` holds the difficulty presets (target share of givens), the two tool economies (starting charges and tool costs for normal and cheater mode), the meter (maximum charges, points per charge and the streak bonus) and the small rewards (segment size, box milestones, placement counts and their bonus points).

`src/palette.ts` holds the six colours and their names. A new theme changes that file alone; run `npx tsx scripts/icons.ts` afterwards to redraw the app icons from it. Saved games store symbol numbers, so they load unchanged under a new palette.

## Layout

- `src/core/`: grid geometry, seeded RNG, the singles solver and the generator. No DOM.
- `src/game/state.ts`: placements, meter, tools, completions and save format.
- `src/settings.ts`: the settings, their storage and which help each one shows.
- `src/ui/`: the app shell, canvas renderer for the map and cross view, and the symbols.
- `src/gen.worker.ts`: the generator worker. `src/sw-template.js` becomes `sw.js` at build time.
- `tests/`: vitest suites, including an independent backtracking counter used to cross-check uniqueness.

## Not yet

Sound, co-op and shared daily boards, accounts and leaderboards are out of scope for this prototype. Seeds can be typed into the new puzzle dialog, but there is no share link yet.

## Deploying

The site runs on Vercel at https://huefield.amicklabs.com, in the Amick Labs team's `huefield` project. Every push to `master` deploys to production. Pull requests get preview deploys. `vercel.json` sets the build and serves `sw.js`, `index.html` and the manifest with `no-cache`, so a new deploy reaches installed copies of the app on their next visit.
