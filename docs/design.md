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

- Six colours tuned for normal vision, each at least 4.5:1 against black, so they read on the Map's dark boxes. Colour-blind separation is left for a later theme option. Shapes must stay distinct at small sizes: circle, square, triangle, diamond, star, cross or similar.
- Input is a two-step picker: a row of 6 colours, then a row of 6 shapes. Both rows fit across a phone screen. The picker sits at the bottom, just above the tabs, in the same place in every view, where a thumb reaches it. A pick carries between views.
- Pick a colour and a shape, find where that symbol goes, then tap the cell. After placing it, the player can follow the same symbol on the Map or swipe to another box that needs it.
- Either half of the pick can change while the other stays. In Box view, switching to a colour whose matching shape is already in the box drops the shape. A symbol carried into a box that has it stays available on the Map, but in that box the shape is disabled and only the colour is active.
- The Map keeps the matching symbols bright and turns the rest into dots. A colour alone shows all six shapes in that colour. A shape alone shows it in all six colours. Picking both adds the row and column lines described below. Tapping a box opens it. All placements happen in Box view.
- In the box close-up a picked colour lights the shapes the box still needs. Tapping an empty cell with a whole symbol picked places it; a wrong one bounces. Tapping with no whole symbol picked, or tapping a filled cell, does nothing.

## 2. Help: bookkeeping is free, reasoning is cheating

The line that matters is between bookkeeping and reasoning. Bookkeeping means gathering facts already on the board that are tedious to collect on a 36×36 grid. Helping with that isn't cheating. Reasoning means deciding where something must go, and doing that for the player is.

The player this is built for is an honest lifelong Sudoku player. Help bought with points reads as "earn a few cheats", so he'd either ignore it or feel he hadn't really solved the puzzle. There is no tool shop, no meter and nothing to spend. The challenge is the size; the fun is the map filling up and the small rewards along the way.

Always on, in every mode:

| Help | What it does |
|---|---|
| Margins | For each row and column of the open box, the symbols already used elsewhere along that full line. With nothing picked, each margin square is a 6×6 grid of all 36. Pick a colour and it shows only that colour's six shapes at twice the size, each shape in a fixed slot and a faint dot where the line hasn't used it. Pick a shape with no colour and it shows that shape's six colours the same way. While a symbol is picked, it shows that one symbol filling the square, or nothing. |
| Box check | In the box close-up, pick a colour and the shapes the box is missing light up. Pick one and the margins show only that symbol, large, on each row and column that already has it, and the Map fades everything but its copies. Finding the open cell from there is the player's job. |
| Map lines | In boxes missing the picked symbol, lines in its colour cross the rows and columns that already contain it. The lines run through empty cells and colour the dots they touch. Boxes that already have the symbol keep their grey dots. The player looks for gaps and decides which box to open. |

Cheater mode only:

| Help | What it does |
|---|---|
| Greyed cells | With a symbol picked, the empty cells in the box where it can't go turn grey. |
| Sure moves | How many sure moves the open box has, or "try Box N" when it has none. |
| Compass | A button at the end of the sure-moves line. Points to the nearest box with a move findable by simple scanning, without naming the cell. |

Selecting a cell is gone, and with it everything that hung off a selected cell: its pink outline and the outlines on its row and column margins, the board row and column needs panels under the box, and in cheater mode the "Could be" line and panel, the ringed possibilities and the picker limited to the cell. The player picks the symbol first, so nobody took the step of selecting a cell.

Spotlight, which shaded every cell on the board where a symbol couldn't go, is gone. The Map draws the lines through the boxes still missing the picked symbol. Shading individual cells in Box view stays in cheater mode.

The Filter, which showed only the pieces of one colour, is gone too. It didn't help with deduction: colours are easy to see in a 6×6 box, the margins already narrow to one colour when it is picked, and Sudoku reasoning works one symbol at a time, not one colour at a time. With it gone, normal play has no tool buttons.

Cheater mode is off by default. The game is meant to be handed over slightly too hard rather than slightly too easy. Hints and colour names are settings too, also off by default, so the screen carries as few words as possible.

### Streak

The streak is a quiet counter: five small pips in the top bar, one lit per correct placement in a row, staying full past five. A wrong placement bounces back with no other penalty and empties them. It feeds nothing. It is only a mild nudge against guessing.

## 3. The world map: 36 boxes as levels

Pick red on the Map and a dash under the star means a red star is worth looking for. The game checks boxes missing a red star. If five rows already have one elsewhere, count the blanks in the sixth row inside the box. One or two blanks earn a dash. Count before checking columns, so the dash makes no promise of a move. The same rule works down a column.

A placement can create a lead. Suppose the remaining row has three blanks, one already ruled out by its column. Placing a red star in another box can rule out a second blank and leave just one. The dash also appears when the last placement of that symbol crosses a blank in that remaining row or column, however many blanks it has. The Map keeps the last move’s row and column bright for as long as that symbol is picked. Switch away and the lines disappear. Pick it again and they return. The save records the last correct cell so that reopening the Map restores the symbol, locator and lines. Older saves start tracing with the next correct tap.

A correct tap saves the move and locks input. The margins stay in place while the new symbol pops into its cell with a ring and two sparks. After 420 ms the grid starts to shrink. It takes 480 ms to reach its box on the Map, where the trace appears and input resumes. With reduced motion on, the new symbol stays still for 240 ms before the Map opens. A wrong tap still bounces in Box view.

The 36 boxes are levels on a world map. The map is the board with the Box view's locator above it, in the same place, so the game plays without reading any words: every box is the page's dark navy, with none marked as current on the board (the locator shows that, and tapping it opens that box), on slightly lighter grey lines (pure black glared against the bright symbols), with no difference between givens and placed symbols, the Compass target shows in cheater mode, and the picker shows matching symbols and their lines. Counts, the collection and the puzzle's seed and record live on a Stats screen from the menu. The bar at the top shows overall progress as a green bar only, with no percentage beside it.

- Finishing a box, a full row or a full column plays a celebration. One placement that finishes several at once is a combo and gets a bigger one.
- Placing all 36 copies of a symbol unlocks it as a collectible.
- No view marks the best boxes, finished boxes or finished lines. The Map dropped those marks, along with per-box fill bars, so it stays a plain picture of the board. The ranking of boxes by moves findable by simple scanning (top 3 by default, set in the config) survives only behind cheater mode's sure-move line, which points to the nearest of them when the current box has none.
- In cheater mode the Compass points to the nearest box with any move, marked or not, and says how many moves wait there.

## 4. Every step solvable without guessing

The generator guarantees that at every point in the puzzle at least one move can be found with the two simplest techniques:

- **Naked single.** A cell where only one symbol is still possible.
- **Hidden single.** A row, column or box where a symbol has only one possible cell.

A puzzle that a singles-only solver can finish has exactly one solution, so this check also covers uniqueness. It's also much cheaper than the SAT solver from the research step, so generation can run in the browser.

Method:

1. Build a full grid from the pattern `cell(r,c) = (6·(r mod 6) + ⌊r/6⌋ + c) mod 36`.
2. Shuffle it: relabel symbols, permute rows within bands, permute bands, do the same for columns, optionally transpose.
3. Remove clues in random order. After each removal, run the singles solver (hidden singles only; see below). If it can't finish, put the clue back.
4. Stop at a target share of givens. That share is the difficulty setting.

Generation runs in a Web Worker so the page stays responsive. It takes a seed, so a puzzle can be reproduced and shared as a seed.

The research step's SAT run got down to 621 givens (48%) before stalling. The singles-only constraint will probably leave more givens than that. The prototype should measure where it lands and report it.

### Moves the generator allows

The owner decided (issue #50) that the game should never need "only one symbol fits this cell" moves. So the generator's solver now uses hidden singles only, in rows, columns and boxes. A naked single can still turn up while playing, but some hidden single is always available too. Until then the generator also accepted naked singles; `moves: 'singles'` still reproduces that generator byte for byte, for measuring.

Play is symbol first and box by box: pick a symbol, find the one cell in this box where it fits. The New puzzle dialog has a "Box moves only" switch, off by default, that works with every difficulty. With it on, the solver accepts just one move, a symbol with only one possible cell in its box, and the puzzle can be finished with box moves alone. The game saves the choice with the puzzle. Older saves store their givens and solution, so they load and play as they were.

Each mode still finishes with a deterministic singles solve, so every puzzle has exactly one solution. When a target share is out of reach, the generator stops at the lowest share it can get.

Measured on lego (i5-8500) in Node with `npm run bench 24 <share> <moves>`, 24 seeds per cell:

| Level | Naked + hidden (old) | Hidden only (default) | Box only |
|---|---|---|---|
| Gentle (65%) | 65.0%, 11 ms | 65.0%, 18 ms | 65.0%, 19 ms |
| Standard (55%) | 55.0%, 38 ms | 55.0%, 59 ms | 55.0%, 74 ms |
| Hard (no target) | 47.1% (611), 46.6 to 47.9%, 502 ms | 47.3% (614), 46.5 to 48.1%, 585 ms | 48.0% (622), 47.0 to 49.2%, 360 ms |

Times are means per puzzle. All three reach the Gentle and Standard targets. At Hard, dropping naked singles costs 3 givens on average and box-only costs 11. Box moves are far stronger than the issue's first estimate suggested. Box-only Hard is the fastest, probably because a box-only solve gets stuck sooner on each rejected removal.

In the headless Chromium worker, measured over 6 seeds: Standard 44 to 72 ms hidden-only and 60 to 81 ms box-only; Hard 419 to 579 ms hidden-only and 265 to 319 ms box-only.

An independent box-only player in the tests (`tests/helpers/boxPlay.ts`) finishes every box-only puzzle and gets stuck on default Standard puzzles. On the old generator's puzzles it stopped with 526 to 536 cells still empty at Standard and 645 to 655 at Hard (4 seeds each).

The hint features (sure moves, the Compass, the Map's best boxes) still count every kind of single, in all modes.

## Views

A box can't be solved by looking at the box alone, so the player moves between two views.

1. **World map.** All 36 boxes zoomed out, with nothing on it but the board, every box the same dark navy, and the picker's dots and lines. Tap a box to open it.
2. **Box close-up.** The 6×6 box at full size, the main place to play. Its header is only a locator map of the 36 boxes, sized to 9% of the screen height (48 to 88 px), with no name, count or arrow buttons; swipes and the arrow keys move between boxes. The margins show, for each row and column of the box, which symbols are already used elsewhere along that full line. The box sits centred in the room above the picker, as the Map does. Placing and the box check live here, and in cheater mode the greyed cells, the sure-move line and the Compass.

Swiping from a box close-up should move to the neighbouring box. The grid moves with the finger, so it feels like sliding a sheet rather than paging:

- Only the cells move. They sit in a square window of their own beside the margins; a drag slides a track in that window that carries the current box and, drawn once when the drag starts, its neighbours along the drag's axis. The margins and the locator update after the grid settles.
- A touch becomes a drag after 12 px and locks to the axis it moved along first. Below that it is a tap; from then on it never is.
- On release (`src/ui/swipePhysics.ts`, unit-tested): speed against the drag springs back; 1.6 px/ms or more moves two boxes and 3.2 or more three (the most); 0.25 px/ms or more, or a drag past halfway, moves one; anything else springs back. The speed comes from the last 100 ms of movement, and a finger held still for 80 ms before letting go has none. The board edge holds the result in range.
- The grid glides to rest on an ease-out curve whose starting speed matches the finger's, taking 180 to 340 ms, plus 120 ms for each box beyond the first. Towards the board edge it gives less and less (a rubber band) and never moves past.
- A drag anywhere in the box view, locator and margins included, moves the grid the same way, which was simpler than making those parts ignore it and keeps a bigger target for the thumb.
- With `prefers-reduced-motion` the grid still follows the finger, but a release moves at once.

An earlier Cross view showed a box with its band and stack, with zoom. The owner never used it; the Map's lines and the box margins carry the same facts, so it was removed.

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
- Project name.
