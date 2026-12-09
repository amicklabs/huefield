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

**Settings and cheater mode.** The menu button opens a settings sheet with three switches, all off by default, a Stats button and the New puzzle button. The game is meant to be handed over slightly too hard rather than slightly too easy, with as few words on screen as possible.

- **Cheater mode** turns on the help that reasons for the player: the "Could be" line and "This cell could be" panel, ringed possibilities in the needs lists, the picker limited to what the selected cell could be, the sure-move line with its "Try Box N" pointer, and the Compass button at the end of that line. With it off, a selected cell takes any colour and shape and a wrong placement bounces.
- **Show hints** turns on the hint line, the text in tool banners, the cross view note and longer toasts. With it off, the needs lists are headed "Row 7" and "Col 33", each with a small board icon marking the line.
- **Colour names** shows the names under the colour chips.

These stay in both modes, free: the needs lists for the selected cell's board row and column, the margins, the picker's dimming on the Map and Cross boards, the box check, the paint-chip colour buttons and the rewards. They gather facts already on the board, which is bookkeeping, not reasoning. There is no tool shop and nothing to earn or spend. The bottom tabs are icons, with labels for screen readers. Settings save to localStorage under their own key, so game saves load unchanged.

The sections below describe everything with cheater mode and hints on.

**Rules and symbols.** Classic Sudoku on 36 rows, 36 columns and 36 boxes of 6x6. The colours are six distinct hues with everyday names: red, orange, yellow, green, blue and purple. They were tuned together so every pair stays apart under simulated deuteranopia and protanopia, and a test checks it. Shapes are circle, square, triangle, diamond, star and cross, drawn with a dark outline so yellow stays visible on the light board. Wherever a colour stands alone, such as the colour buttons, it shows as a short rounded bar (a paint chip) rather than a dot, so it never reads as a circle. The colour buttons also carry the colour's name.

**Generator.** It builds a full grid from the pattern `cell(r,c) = (6(r mod 6) + floor(r/6) + c) mod 36`, then relabels symbols, permutes rows within bands, permutes bands, does the same for columns and may transpose. It then removes clues in a seeded random order and keeps each removal only if a solver that knows nothing but naked and hidden singles can still finish. That guarantees a unique solution and at least one single at every step. Generation runs in a Web Worker. The same seed always gives the same puzzle.

Measured on this machine at the hardest setting (no givens target), over 20 seeds in Node: 47.1% givens on average (611 of 1,296, range 46.6% to 47.9%), in about 0.5 s per puzzle. In headless Chromium the worker took 0.41 to 0.47 s per puzzle. At the default 55% target a puzzle takes about 40 ms. Every remaining given is needed: removing any one breaks the singles solve.

**Box check (both modes).** In the box close-up with no cell selected, picking a colour lights the shapes of that colour the box still needs: their icons show in the picked colour and the rest stay grey. The buttons themselves don't change. Tapping through the six colours gives the box's full list. Tapping a lit shape checks it: the margins show that one symbol, large, on each board row and column that already has it. The player finds the open cells from there. In cheater mode the empty cells whose row or column already has it also turn grey, which points straight at the open cells. The checked shape keeps the same white ring as the picked colour. Tapping it again, tapping the colour again, tapping any cell or moving to another box leaves the check. A check is the same pick as a colour and shape picked on the Map or Cross view (see the picker below), so it carries between views, and clearing it in one clears it in all three. With a cell selected, a shape tap places the symbol instead. With hints on, a banner names the checked symbol and the hint line says what a shape tap will do.

**Compass (cheater mode).** A round button at the end of the sure-move line. It points to the nearest box holding a single, among all boxes with one, not only the 3 with the most. With hints on it says how many moves wait there and which way it is. Normal play has no tool buttons at all. The Filter, which showed only one colour's pieces, is gone: Sudoku reasoning works one symbol at a time, and the margins already fade the other colours when one is picked. Spotlight is gone too: the box check answers the same question one box at a time.

**Top bar.** The menu button, a green bar for overall progress that fills the width between them, and the streak pips. No numbers.

**Streak.** Five small pips in the top bar, beside the overall progress bar. Each correct placement in a row lights one, and they stay full past five. A wrong placement bounces back and empties them, with no other penalty. The streak feeds nothing; it is a mild nudge against guessing.

**Picker.** The six colours and six shapes sit at the bottom of the screen, just above the tabs, in the same place in all three views, where a thumb reaches them. A pick carries between views. On the Map and Cross views no cell is selected, so the picker never places anything there. It shows where symbols already sit. With a colour picked, every placed symbol of that colour stays bright and everything else dims hard. With a shape picked and no colour, that shape stays bright in all six colours. With a colour and a shape picked, only the placed copies of that one symbol stay bright. Empty cells always dim, so nothing says where a symbol could go; that stays cheater mode only. In the Box view a shape tap places the symbol when a cell is selected and checks it when none is (see Box check). With hints on, a hint line sits just above the picker.

**World map.** Only the board: all 36 boxes, the box you're on in white and the rest in one flat dark grey, just lighter than the page so the gaps between boxes still show, that every symbol colour still reads on. The map draws givens and placed symbols alike (the Box view keeps the given shading), and, in cheater mode, the Compass target in pink. The board is as large as the screen width allows, centred in the room above the picker. A pick dims every cell's background alike and redraws only the matching symbols at full strength, so a match never sits on a bright cell; the box you're on dims a little less so it stays findable, and the other boxes dim towards their own grey so they still stand apart from the page. Tap a box to open it; the pick comes along, so a symbol picked on the map is checked in the box.

**Stats.** A Stats button on the menu sheet opens what used to sit under the map: the key for the map's marks, counts of cells, boxes, lines and the moves available now, the collection (a symbol is collected once all 36 copies are placed), and the seed, givens, best streak and bounces. The rewards and celebrations still fire as they play; only their standing record moved here.

**Cross view.** The chosen box with its full band and stack, the 11 boxes that constrain it. It zooms 1x to 3x with the − and + buttons (no zoom label) and pans by dragging. Tap a box to centre on it and tap again to open it, or use the button at the top right that carries the Box tab's icon. The picker dims it the same way as the map, across the band and stack. With a colour and shape picked (the same pick as a box check), only that symbol's copies and the centre box stay bright, so the copies stand out without reading a single shape. In cheater mode only the centre box's cells where the symbol could still go stay bright. Tapping another box keeps the pick. The bright copies are facts already on the board, the information behind cross-hatching, and outside cheater mode the view draws no conclusion. Like the map, it draws no other marks: no outlines on the best or finished boxes and no ticks on finished lines. The only rings are white round the centre box and, in cheater mode, pink round the Compass target.

**Box close-up.** The 6x6 box at full size, above the picker. The header is a 6x6 locator map (48 px) that shows where the box sits on the board, with finished boxes in gold and a Compass target in pink. There is no box name, fill bar or count on screen; screen readers still hear the box number (1 to 36, reading order) and how full it is. The margins show, for every row and column of the box, a small 6x6 matrix of the symbols already used elsewhere along that full line (colour by row, shape by column). In cheater mode the sure-move line sits beside the locator, with the Compass at its end. It counts the box's sure moves (cells a naked or hidden single fills) without saying where; with none, it names the nearest of the 3 boxes with the most moves and takes you there. With a cell selected, the line above the picker shows what that cell could be: the symbols its board row and board column both need that the box doesn't have yet. The picker agrees: colours with none of them are dimmed, and only those shapes are lit and tappable. Under the box, "This cell could be" shows them large and says whether the cell is solvable now. With several possibilities and no single, it says the cell isn't solvable yet and points to the box's other sure moves or to a box that has one. With a hidden single, it names the unit where one of them has no other place, but not which symbol. Under that, "Board row" and "Board column" list everything those full 36-cell lines still need, with the cell's possibilities ringed. Its row and column margins are outlined. Picking a colour fades the other colours in the margins and in these lists. Swipe anywhere on the locator, margins or grid, or use the arrow keys on a keyboard, to move to a neighbouring box. There are no arrow buttons.

**Celebrations.** Finishing a box, row or column shows a burst; one placement that finishes several at once is a combo with a bigger one. Finishing the puzzle gets the biggest. Smaller wins come between them as a gold note at the top of the screen: a 6-cell row or column inside a box that the player filled at least 3 cells of, a box reaching half and three quarters of its empty cells, and the 5th, 10th and every 25th correct placement. `npm run rewards` measures how often they come: on five Standard seeds the first reward came after 5 placements instead of 191, with 12.6 rewards in the first 100 placements instead of none.

**Platform.** TypeScript and Vite, no framework. It is a PWA with a web manifest, PNG and maskable icons, a service worker that precaches the build for offline play, standalone display, safe-area padding and no double-tap zoom. Touch targets are at least 44 px. Progress saves to localStorage after every move.

## Tuning

`src/config.ts` holds the difficulty presets (target share of givens), how many boxes count as having the most moves (cheater mode's sure-move line points to the nearest of them), the number of streak pips and the small rewards (segment size, box milestones and placement counts).

`src/palette.ts` holds the six colours and their names. A new theme changes that file alone; run `npx tsx scripts/icons.ts` afterwards to redraw the app icons from it. Saved games store symbol numbers, so they load unchanged under a new palette.

## Layout

- `src/core/`: grid geometry, seeded RNG, the singles solver and the generator. No DOM.
- `src/game/state.ts`: placements, the streak, completions, the board reads behind the help, and the save format. Saves from before the meter was removed still load; their `charges` and `points` are dropped.
- `src/settings.ts`: the settings, their storage, which help each one shows and which tools appear.
- `src/ui/`: the app shell, canvas renderer for the map and cross view, what the Map and Cross views dim for a pick (`pickHighlight.ts`), the cheater-mode cells a check rules out (`crossHighlight.ts`) and the symbols.
- `src/gen.worker.ts`: the generator worker. `src/sw-template.js` becomes `sw.js` at build time.
- `tests/`: vitest suites, including an independent backtracking counter used to cross-check uniqueness.

## Not yet

Sound, co-op and shared daily boards, accounts and leaderboards are out of scope for this prototype. Seeds can be typed into the new puzzle dialog, but there is no share link yet.

## Deploying

The site runs on Vercel at https://huefield.amicklabs.com, in the Amick Labs team's `huefield` project. Every push to `master` deploys to production. Pull requests get preview deploys. `vercel.json` sets the build and serves `sw.js`, `index.html` and the manifest with `no-cache`, so a new deploy reaches installed copies of the app on their next visit.
