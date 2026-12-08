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
- Input is a two-step picker: a row of 6 colours, then a row of 6 shapes. Both rows fit across a phone screen.
- In cheater mode, with a cell selected, the picker dims colours and shapes that are no longer possible for that cell, matching the cell's list of possible symbols. Ruling them out is bookkeeping; choosing among the rest is the player's reasoning.

## 2. Narrowing tools, earned by playing

| Tool | What it does |
|---|---|
| Box check (free, cheater mode) | In the box close-up, with no cell selected, tap a shape the box is missing. Every empty cell in the box whose row or column already has it is crossed off. The player picks what to check and reads the result. |
| Spotlight | Pick a symbol. The board shades every cell where it can't go. Often a box lights up with a single spot left. |
| Colour filter | Shows only the placed symbols of one colour, so the player can solve the colour question across the board. |
| Compass | Points to a box that contains a move findable by simple scanning, without naming the cell. |

The tools cost charges. Each correct placement adds charge to a meter. A streak of correct placements adds more per placement. A wrong placement bounces back with no other penalty, but it resets the streak.

Costs and meter sizes are tuning values in one config file, so playtesting can change them without code changes. There are two economies. Normal play is the stricter one: a new puzzle starts with 3 charges, Spotlight and Colour filter cost 2 and Compass 3. Cheater mode, which also shows the box check and the selected cell's possible symbols, starts with 6 charges and costs 1, 1 and 2. A charge comes every 3 correct placements, faster on a streak.

The help that answers for the player (the cell's possible symbols, lit and dimmed picker buttons, sure-move counts and the box check) sits behind a cheater mode that is off by default. The game is meant to be handed over slightly too hard rather than slightly too easy. Hints and colour names are settings too, also off by default, so the screen carries as few words as possible.

## 3. The world map: 36 boxes as levels

The 36 boxes are levels on a world map. Each box has its own progress bar. The whole grid shows overall progress.

- Finishing a box, a full row or a full column plays a celebration. One placement that finishes several at once is a combo and gets a bigger one.
- Placing all 36 copies of a symbol unlocks it as a collectible.
- The map marks the few boxes with the most moves findable by simple scanning (3 by default, set in the config). Early on most boxes hold a move, so marking every one would say little; ranking them points to where the work is richest. Work next door adds moves to a box, so the player can watch the marks move.
- The Compass still earns its cost: it points to the nearest box with any move, marked or not, and says how many moves wait there.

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

1. **World map.** All 36 boxes zoomed out. Shows progress, "ready" boxes and completed rows and columns. Tap a box to open it.
2. **Cross view.** The chosen box in the middle, with the 6 rows running across and the 6 columns running down through it. That's the 11 boxes that affect this one, and nothing else. On a phone the full strips are too wide, so this view pans and zooms, or shows the strips at reduced size.
3. **Box close-up.** The 6×6 box at full size, the main place to play. The margins show, for each row and column of the box, which symbols are already used elsewhere along that full line. The tools mostly act here.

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
- How generous should the tool economy be? To tune in the config.
- Does the cross view work on a phone, or does the margin information in the box close-up make it unnecessary?
- Project name.
