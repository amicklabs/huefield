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
npm run bench      # generator speed and givens share in Node: npm run bench -- 20 0 [hidden|box|singles]
npm run rewards    # how soon and how often rewards come: npm run rewards -- 5 0.55
npm run screenshots  # after a build: phone-size screenshots of each view into docs/screenshots/
npm run check:swipe  # after a build: drags, flicks and taps on the box grid, with real touch events, headless
```

The service worker only registers in the production build, so test offline play and installing with `npm run build && npm run preview`.

## What's implemented

**Settings and cheater mode.** The menu button opens a settings sheet with three switches, all off by default, a Stats button and the New puzzle button. The game is meant to be handed over slightly too hard rather than slightly too easy, with as few words on screen as possible.

- **Cheater mode** turns on the help that reasons for the player: the empty cells where the picked symbol can't go turn grey, the sure-move line with its "Try Box N" pointer, and the Compass button at the end of that line.
- **Show hints** turns on the hint line, the text in tool banners and longer toasts.
- **Colour names** shows the names under the colour chips.

These stay in both modes, free: the margins, the Map's lines and shape dashes, the box check, the paint-chip colour buttons and the rewards. They gather facts already on the board, which is bookkeeping, not reasoning. There is no tool shop and nothing to earn or spend. The bottom tabs are icons, with labels for screen readers. Settings save to localStorage under their own key, so game saves load unchanged. Keys from older versions are ignored on load and dropped on the next save.

The sections below describe everything with cheater mode and hints on.

**Rules and symbols.** Classic Sudoku on 36 rows, 36 columns and 36 boxes of 6x6. The colours are six distinct hues with everyday names: red, orange, yellow, green, blue and purple. They are tuned for normal colour vision and for the Map's dark boxes: every colour keeps at least 4.5:1 contrast against black (red and purple were lightened for it, and purple leans towards magenta to stay clear of blue), and a test checks that and the pairwise difference. Colour-blind separation is left for a separate theme. Shapes are circle, square, triangle, diamond, star and cross, drawn with a dark outline so yellow stays visible on the light board. Wherever a colour stands alone, such as the colour buttons, it shows as a short rounded bar (a paint chip) rather than a dot, so it never reads as a circle. The colour buttons also carry the colour's name.

**Generator.** It builds a full grid from the pattern `cell(r,c) = (6(r mod 6) + floor(r/6) + c) mod 36`, then relabels symbols, permutes rows within bands, permutes bands, does the same for columns and may transpose. It then removes clues in a seeded random order and keeps each removal only if a solver that knows nothing but hidden singles (a symbol with one possible cell in a row, column or box) can still finish. So a puzzle never needs "only one symbol fits this cell", it has a unique solution, and some hidden single is available at every step. Generation runs in a Web Worker. The same seed always gives the same puzzle.

Measured on this machine at the hardest setting (no givens target), over 24 seeds in Node: 47.3% givens on average (614 of 1,296, range 46.5% to 48.1%), in about 0.59 s per puzzle. In headless Chromium the worker took 0.42 to 0.58 s. At the default 55% target a puzzle takes about 60 ms. Every remaining given is needed: removing any one breaks the hidden-singles solve. The old generator, which also allowed naked singles, reached 47.1% (611 givens); `npm run bench -- 24 0 singles` still measures it.

**Box moves only.** A switch in the New puzzle dialog, off by default, that combines with any difficulty. The generator then accepts only one move: a symbol with a single possible cell in its box, so box moves alone can finish the puzzle. The choice saves with the game. Over 24 seeds in Node, box-only puzzles reach the Gentle (65%) and Standard (55%) targets and bottom out at 48.0% givens at Hard (622 of 1,296, range 47.0% to 49.2%). Standard takes about 74 ms and Hard about 0.36 s. `npm run bench -- 24 0 box` measures it, and docs/design.md has the table for all three solvers.

**Placing (both modes).** Play goes symbol first. In the box close-up, picking a colour lights the shapes of that colour the box still needs: their icons show in the picked colour and the rest stay grey. The buttons themselves don't change. Tapping through the six colours gives the box's full list. Tapping a lit shape picks that symbol, and the margins show it, large, on each board row and column that already has it. The player finds where it goes from there and taps that cell. A wrong symbol bounces and empties the streak. A correct tap saves the move straight away. A ring and two sparks appear around the new symbol, then the box shrinks into its place on the Map. The game ignores input until the box lands. With reduced motion on, the symbol settles briefly and the Map opens without the zoom. The symbol stays picked for the next box that needs it. In a box that already has it, the shape is grey and tapping an empty cell does nothing. With no whole symbol picked, or on a filled cell, a tap does nothing. There is no cell selection. In cheater mode the empty cells whose row, column or box rules the symbol out turn grey, which points straight at the open cells. The picked shape keeps the same white ring as the picked colour. Tapping it again or tapping the colour again drops it. The pick is the same one the Map uses (see the picker below), so it carries between views and between boxes. With hints on, a banner names the picked symbol and the hint line says what to tap next.

**Compass (cheater mode).** A round button at the end of the sure-move line. It points to the nearest box holding a single, among all boxes with one, not only the 3 with the most. With hints on it says how many moves wait there and which way it is. Normal play has no tool buttons at all. The Filter, which showed only one colour's pieces, is gone: Sudoku reasoning works one symbol at a time, and the margins already fade the other colours when one is picked. Spotlight is gone too. Picking a symbol draws its lines on the Map.

**Top bar.** The menu button, a green bar for overall progress that fills the width between them, and the streak pips. No numbers.

**Streak.** Five small pips in the top bar, beside the overall progress bar. Each correct placement in a row lights one, and they stay full past five. A wrong placement bounces back and empties them, with no other penalty. The streak feeds nothing; it is a mild nudge against guessing.

**Picker.** Both views share the six colours and six shapes above the tabs. Tap a colour or shape again to drop just that half. With a star picked you can step through the colours looking for stars. In Box view, if you switch from red to orange and the box already has an orange star, orange stays picked and the star clears. On the Map you can always pick any symbol.

**Finding a move.** Pick a colour on the Map. A dash under a shape means there is a promising row or column somewhere on the board. A dash can still leave several choices. Pick a shape too and only copies of that symbol stay bright. In boxes that still need it, coloured lines run through every row and column that already has it. Dots on the lines take the same colour. Look for a box with just one empty space between the lines, then tap the box to place the symbol. The Map keeps the row and column of your last move lit whenever you pick that symbol. Reopening the game on the Map restores the last move and its pick.

**World map.** The locator on top, in the same place as in the Box view (tap it to open the box it marks), then the board: all 36 boxes in the page's dark navy, with the lines between them and the border round the board in a slightly lighter grey. Pure black was tried and glared against the bright symbols; the navy is the same ground the Box view margins use. The box you're on isn't marked on the board: on the map you scan for the next box to work, a white box made yellow hard to see, and the locator above shows where you are. The map draws givens and placed symbols alike (the Box view keeps the given shading), and, in cheater mode, the Compass target in pink. The board is as large as the screen width allows, centred in the room above the picker. Pick just a colour or a shape to keep every match bright and turn the other symbols into small grey dots. Tap any box to open it.

**Stats.** A Stats button on the menu sheet opens what used to sit under the map: the key for the map's marks, counts of cells, boxes, lines and the moves available now, the collection (a symbol is collected once all 36 copies are placed), and the seed, givens, best streak and bounces. The rewards and celebrations still fire as they play; only their standing record moved here.

**Box close-up.** The 6x6 box at full size, centred in the room above the picker. The header is a 6x6 locator map that shows where the box sits on the board, with finished boxes in gold and a Compass target in pink. Tap it to go back to the map; on the map, tapping it opens the box again, so the locator toggles between the two views. Its size follows the screen's height, 9% of it between 48 and 88 px: about 60 px on a 667 px-tall phone and 81 px on an 896 px one, so the box and picker still fit without scrolling. There is no box name, fill bar or count on screen; screen readers still hear the box number (1 to 36, reading order) and how full it is. The margins show, for every row and column of the box, a small 6x6 matrix of the symbols already used elsewhere along that full line (colour by row, shape by column). In cheater mode the sure-move line sits beside the locator, with the Compass at its end. It counts the box's sure moves (cells a naked or hidden single fills) without saying where; with none, it names the nearest of the 3 boxes with the most moves and takes you there. Picking a colour narrows the margins to that colour's shapes. Drag anywhere in the view, or use the arrow keys on a keyboard, to move to a neighbouring box; the pick comes along. Only the cells move: the grid follows the finger along one axis, chosen by the first 12 px of movement, with the next box sliding in beside it, while the margins and the locator stay put until it settles. Let go past halfway, or with some speed, and it moves one box; a fast flick carries on for two or three; a short drag held still springs back. At the board edge the grid gives a little and springs back. A drag that starts on the locator or the margins moves the grid the same way. A drag never counts as a tap, so a swipe can't place a symbol. With reduced motion turned on, the box changes at once instead of gliding. There are no arrow buttons.

**Celebrations.** Finishing a box, row or column shows a burst; one placement that finishes several at once is a combo with a bigger one. Finishing the puzzle gets the biggest. Smaller wins come between them as a gold note at the top of the screen: a 6-cell row or column inside a box that the player filled at least 3 cells of, a box reaching half and three quarters of its empty cells, and the 5th, 10th and every 25th correct placement. `npm run rewards` measures how often they come: on five Standard seeds the first reward came after 5 placements instead of 191, with 12.6 rewards in the first 100 placements instead of none.

**Platform.** TypeScript and Vite, no framework. It is a PWA with a web manifest, PNG and maskable icons, a service worker that precaches the build for offline play, standalone display, safe-area padding and no double-tap zoom. Touch targets are at least 44 px. Progress saves to localStorage after every move.

## Tuning

`src/config.ts` holds the difficulty presets (target share of givens), how many boxes count as having the most moves (cheater mode's sure-move line points to the nearest of them), the number of streak pips and the small rewards (segment size, box milestones and placement counts).

`src/palette.ts` holds the six colours and their names. A new theme changes that file alone; run `npx tsx scripts/icons.ts` afterwards to redraw the app icons from it. Saved games store symbol numbers, so they load unchanged under a new palette.

## Layout

- `src/core/`: grid geometry, seeded RNG, the singles solver and the generator. No DOM.
- `src/game/state.ts`: placements, the streak, completions, the board reads behind the help, and the save format. Saves from before the meter was removed still load; their `charges` and `points` are dropped.
- `src/settings.ts`: the settings, their storage, which help each one shows and which tools appear.
- `src/ui/`: the app shell, the Map's canvas renderer, Map fading and crossings (`pickHighlight.ts` and `mapLines.ts`), the picker's state and what a cell tap does (`pickerState.ts`) and the symbols.
- `src/gen.worker.ts`: the generator worker. `src/sw-template.js` becomes `sw.js` at build time.
- `tests/`: vitest suites, including an independent backtracking counter used to cross-check uniqueness.

## Not yet

Sound, co-op and shared daily boards, accounts and leaderboards are out of scope for this prototype. Seeds can be typed into the new puzzle dialog, but there is no share link yet.

## Deploying

The site runs on Vercel at https://huefield.amicklabs.com, in the Amick Labs team's `huefield` project. Every push to `master` deploys to production. Pull requests get preview deploys. `vercel.json` sets the build and serves `sw.js`, `index.html` and the manifest with `no-cache`, so a new deploy reaches installed copies of the app on their next visit.
