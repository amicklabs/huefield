# Giant Sudoku: design

A 36×36 Sudoku built as a phone game. The puzzle stays classic Sudoku. The game takes over the bookkeeping that makes a grid this size miserable on paper, and leaves the deductions to the player.

Working name only. The project needs a real name before it moves out of this scratch folder.

## The problem we're solving

A 36×36 grid has 1,296 cells and 36 symbols. The logic needed is no deeper than a 9×9 puzzle. What makes it hard is tracking up to 36 candidates per cell across a board too big to scan. Reviews of 25×25 paper puzzles describe each one as hours of work, and full pencil marks as unreadable.

The goal is a bigger challenge, not a harder one. The first player it's built for loves Sudoku and wants something larger to work through, not trickier logic. No move should ever need more than the simplest techniques. Size is the challenge.

So the game should:

- do the tracking for the player, on request;
- narrow each choice down to a handful, never to one;
- give a steady stream of small wins across a very long puzzle.

The rule behind every tool: **the game can narrow the choices, but the player makes the final pick.**

## Rules

Classic Sudoku, unchanged. Each of the 36 symbols appears exactly once in:

- each 6×6 box;
- each full row of 36 cells;
- each full column of 36 cells.

Boxes are not independent. Each box shares its 6 rows with the 5 boxes beside it and its 6 columns with the 5 boxes above and below it. Progress in one box opens up its neighbours.

## 1. Symbols: 6 colours × 6 shapes

The 36 symbols are every pairing of 6 colours and 6 shapes, for example a red circle or a blue star. Letters and digits are out. That drops the 0/O, 1/I, 5/S, 8/B confusion entirely.

The bigger win is that it splits every choice in two. A cell asks "which colour?" and then "which shape?", 6 options each, instead of one question with 36 answers.

Requirements:

- Colours come from a colour-blind-safe palette (Okabe-Ito or similar). Shapes must stay distinct at small sizes: circle, square, triangle, diamond, star, cross or similar.
- Input is a two-step picker: a row of 6 colours, then a row of 6 shapes. Both rows fit across a phone screen. The picker sits at the bottom, just above the tabs, in the same place in every view, where a thumb reaches it. A pick carries between views.
- On the Map and Cross views no cell is selected, so the picker places nothing there. It shows where symbols already sit. A colour keeps that colour's placed symbols bright and dims everything else hard. A shape with no colour does the same for that shape in all six colours. A colour and a shape keep only that symbol's copies bright. Empty cells always dim, so it never shows where a symbol could go.
- In cheater mode, with a cell selected, the picker dims colours and shapes that are no longer possible for that cell, matching the cell's list of possible symbols. That does the elimination for the player, so it stays behind cheater mode. In normal play every colour and shape is offered and a wrong pick bounces.

## 2. Help: bookkeeping is free, reasoning is cheating

The line that matters is between bookkeeping and reasoning. Bookkeeping means gathering facts already on the board that are tedious to collect on a 36×36 grid. Helping with that isn't cheating. Reasoning means deciding where something must go, and doing that for the player is.

The player this is built for is an honest lifelong Sudoku player. Help bought with points reads as "earn a few cheats", so he'd either ignore it or feel he hadn't really solved the puzzle. There is no tool shop, no meter and nothing to spend. The challenge is the size; the fun is the map filling up and the small rewards along the way.

Always on, in every mode:

| Help | What it does |
|---|---|
| Row and column needs | With a cell selected, everything its full board row and board column still need, at a readable size. |
| Margins | For each row and column of the open box, the symbols already used elsewhere along that full line. With nothing picked, each margin square is a 6×6 grid of all 36. Pick a colour and it shows only that colour's six shapes at twice the size, each shape in a fixed slot and a faint dot where the line hasn't used it. Pick a shape with no colour and it shows that shape's six colours the same way. While a symbol is being checked, it shows that one symbol filling the square, or nothing. |
| Box check | In the box close-up, with no cell selected, pick a colour and the shapes the box is missing light up. Tap one and the margins show only that symbol, large, on each row and column that already has it, and the Map and Cross views dim everything but its copies. Finding the open cells from there is the player's job. In cheater mode the empty cells it can't use also grey out. |
| Map and Cross dimming | With a colour, a shape or a symbol picked, the Map and Cross boards keep only the matching placed symbols bright and dim everything else. For a symbol, the Cross view shows every copy in the box's band and stack. It is the information behind cross-hatching ("the red star is in 5 of the 6 boxes in this band, so it's ruled out of 5 rows"), shown without reading shapes. |

Cheater mode only:

| Help | What it does |
|---|---|
| Could be | The selected cell's possible symbols, above the picker and in a panel below it, with whether the cell is solvable now. |
| Ringed needs | The cell's possibilities ringed in the row and column needs lists. |
| Limited picker | With a cell selected, only the colours and shapes that could go there are offered. |
| Sure moves | How many sure moves the open box has, or "try Box N" when it has none. |
| Compass | A button at the end of the sure-moves line. Points to the nearest box with a move findable by simple scanning, without naming the cell. |

Spotlight, which shaded every cell on the board where a symbol couldn't go, is gone. The box check answers the same question one box at a time, and the player has to ask it.

The Filter, which showed only the pieces of one colour, is gone too. It didn't help with deduction: colours are easy to see in a 6×6 box, the margins already narrow to one colour when it is picked, and Sudoku reasoning works one symbol at a time, not one colour at a time. With it gone, normal play has no tool buttons.

Cheater mode is off by default. The game is meant to be handed over slightly too hard rather than slightly too easy. Hints and colour names are settings too, also off by default, so the screen carries as few words as possible.

### Streak

The streak is a quiet counter: five small pips in the top bar, one lit per correct placement in a row, staying full past five. A wrong placement bounces back with no other penalty and empties them. It feeds nothing. It is only a mild nudge against guessing.

## 3. The world map: 36 boxes as levels

The 36 boxes are levels on a world map. The map itself is only the board, so the game plays without reading any words: the box being worked on is white and the others a flat dark grey, with no difference between givens and placed symbols, the Compass target shows in cheater mode, and the picker's dimming works across all 36 boxes. Counts, the collection and the puzzle's seed and record live on a Stats screen from the menu. The bar at the top shows overall progress as a green bar only, with no percentage beside it.

- Finishing a box, a full row or a full column plays a celebration. One placement that finishes several at once is a combo and gets a bigger one.
- Placing all 36 copies of a symbol unlocks it as a collectible.
- No view marks the best boxes, finished boxes or finished lines. The Map dropped those marks first, along with per-box fill bars, and the Cross view followed, so both stay a plain picture of the board. The ranking of boxes by moves findable by simple scanning (top 3 by default, set in the config) survives only behind cheater mode's sure-move line, which points to the nearest of them when the current box has none.
- In cheater mode the Compass points to the nearest box with any move, marked or not, and says how many moves wait there.

## 4. Every step solvable without guessing

The generator guarantees that at every point in the puzzle at least one move can be found with the two simplest techniques:

- **Naked single.** A cell where only one symbol is still possible.
- **Hidden single.** A row, column or box where a symbol has only one possible cell.

A puzzle that a singles-only solver can finish has exactly one solution, so this check also covers uniqueness. It's also much cheaper than the SAT solver from the research step, so generation can run in the browser.

Method:

1. Build a full grid from the pattern `cell(r,c) = (6·(r mod 6) + ⌊r/6⌋ + c) mod 36`.
2. Shuffle it: relabel symbols, permute rows within bands, permute bands, do the same for columns, optionally transpose.
3. Remove clues in random order. After each removal, run the singles-only solver. If it can't finish, put the clue back.
4. Stop at a target share of givens. That share is the difficulty setting.

Generation runs in a Web Worker so the page stays responsive. It takes a seed, so a puzzle can be reproduced and shared as a seed.

The research step's SAT run got down to 621 givens (48%) before stalling. The singles-only constraint will probably leave more givens than that. The prototype should measure where it lands and report it.

## Views

A box can't be solved by looking at the box alone, so the player moves between three views.

1. **World map.** All 36 boxes zoomed out, with nothing on it but the board, the current box shown white against dark grey ones, and the picker's dimming. Tap a box to open it.
2. **Cross view.** The chosen box in the middle, with − and + to zoom and a button bearing the Box tab's icon to open it, with the 6 rows running across and the 6 columns running down through it. That's the 11 boxes that affect this one, and nothing else. On a phone the full strips are too wide, so this view pans and zooms, or shows the strips at reduced size. The pick carries over: a symbol checked in the box close-up is the same pick as a colour and shape picked here, and clearing it in one view clears it everywhere. The player may be on an older phone and unable to read the small cells, so everything but the copies dims hard; finding them takes no reading of shapes.
3. **Box close-up.** The 6×6 box at full size, the main place to play. Its header is only a small locator map of the 36 boxes, with no name, count or arrow buttons; swipes and the arrow keys move between boxes. The margins show, for each row and column of the box, which symbols are already used elsewhere along that full line. The box check and the needs lists live here, and in cheater mode the Compass.

Swiping from a box close-up should move to the neighbouring box.

## Platform

- TypeScript, built with Vite. No backend.
- A single-page app that works as a progressive web app: web manifest, service worker for offline play, home-screen install, standalone display, phone safe areas, no accidental double-tap zoom.
- Phone first. Touch targets at least 44 px. It should also work on desktop.
- Progress saves locally (IndexedDB or localStorage) after each move, so closing the app loses nothing.
- Tests for the generator and solver: every generated puzzle is valid, singles-solvable and unique.

## Out of scope for the first prototype

- Sound and other polish beyond basic celebrations.
- Co-op and shared daily boards. These need a backend or a sharing scheme, and can come later.
- Accounts, leaderboards, monetisation.

## Open questions

- What share of givens feels right? To decide in playtesting, using the generator's measurements.
- Does the cross view work on a phone, or does the margin information in the box close-up make it unnecessary?
- Project name.
