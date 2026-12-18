# Handoff: where Hue Field stands (2026-12-17)

Hue Field was built in a single T3 Code scratch thread across PRs #1 to #54. This note sums up that thread so later work can start from it. The design doc and README describe the current behaviour in more detail.

## The game today

- **Board.** A 36×36 grid of 36 boxes, each 6×6. The 36 symbols are 6 colours × 6 shapes. Each row, column and box holds every symbol once.
- **Palette.** Red #E0443A, orange #EB8109, yellow #F7EA61, green #01B983, blue #497CFF, purple #C46BE0. Every colour has at least 4.5:1 contrast against black. A colour-blind theme is deferred.
- **Views.** There are two, Map and Box, switched with the tab bar.
  - The locator, a mini map, sits at the top of both views at `clamp(48px, 9dvh, 88px)`. Tapping it toggles views: on the Map it opens the box, in the Box view it goes back to the Map.
  - The Map draws boxes in #161a22 on grey #282d39 lines. It doesn't mark the current box, and givens look the same as placed symbols.
- **Picker.** A colour row and a shape row sit above the tab bar in both views, and picks are shared between them.
  - Switching colours keeps the shape unless the new symbol is already in the open box. Switching shapes keeps the colour. Tapping the picked colour or shape again drops just that half.
  - On the Map, a pick turns non-matching symbols into small dots. A dash under a shape suggests a row or column worth checking. With a full pick, coloured lines cross used rows and columns in boxes missing that symbol.
- **Placing.** With a full colour+shape pick, tap a cell. There's no cell selection.
  - A wrong placement bounces. Taps with no full pick, or on a filled cell, do nothing.
  - A correct tap saves the move, celebrates it in the cell, then shrinks the box into the Map. Input waits until the box lands. The pick carries over to boxes that need it. The Map traces the last move’s row and column whenever that symbol is picked, even after a reload.
- **Margins.** The Box view's column and row margins show what each board line already uses. With a colour picked, they show that colour's six shapes large, with dots for unused ones. With a full symbol picked, each line shows that one symbol or nothing.
- **Swiping.** The box grid follows the finger and snaps to the next box. A flick carries it 2 or 3 boxes, and it rubber-bands at the board edge. The margins and locator stay still. The tuning numbers live in `src/ui/swipePhysics.ts`.
- **Menu.** Holds stats (counters, collection, seed), settings and New puzzle.
- **Cheater mode** is off by default. It turns on:
  - shading of cells where the picked symbol can't go;
  - a count of sure moves;
  - the Compass.

## Puzzle generation

- The generator removes clues for as long as a singles solver can still solve the puzzle. The `moves` option picks which moves that solver may use:
  - `'hidden'` (default): hidden singles in boxes, rows and columns. Puzzles never need a naked single (a cell where only one symbol fits), because that's the most bookkeeping-heavy move.
  - `'box'`: hidden singles inside boxes only. This is the New puzzle dialog's "Box moves only" option, saved as `boxOnly: true`.
  - `'singles'`: the old behaviour, also allowing naked singles. Kept for byte-for-byte reproduction of old seeds.
- Difficulty levels change only how many clues are given, about 65% on Gentle, 55% on Standard and 47–48% on Hard. The move restriction cost almost no extra clues.

## Removed on purpose

These were tried and taken out. Don't bring them back without asking Nathan.

- **Text.** Percentage text, the box name, count and arrows.
- **Views.** The Cross view.
- **Indicators.** Fill bars, most-moves and done outlines, line ticks, needs panels and could-be panels.
- **Selection and tools.** Cell selection, picker limits, and the Filter, Spotlight and X-ray tools.
- **Map styling.**
  - Greying cells in normal play is now cheater mode only.
  - A white cell behind matching symbols.
  - Outlines.
  - A current-box highlight.
  - A light-grey Map, and a pure-black one.

## Open items

- **Playtest.** Nathan plans to have his dad play before any more design changes. His feedback should drive what comes next.
- **iPhone testing.** Swiping (#54) was only tested in an emulated Chromium browser. Check on a real iPhone:
  - whether the page scrolls or bounces during a drag;
  - flick distance on 120 Hz screens;
  - stutter on older phones.
- **Sure-move count.** In cheater mode it still counts all three kinds of single, including naked singles the puzzle never needs, so it can show more moves than a player can find. A proposed fix: count only the moves the puzzle's `moves` setting allows. Nathan hasn't decided.
- **Parked ideas.** A wordless way to support naked singles, such as a long-press helper, and the tutorial walkthrough. The walkthrough waits until the game settles.
