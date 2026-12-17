# Hue Field: agent instructions

Hue Field is a 36×36 Sudoku played with colour-and-shape symbols. Nathan built it for his 78-year-old dad, who has played Sudoku all his life. Read `docs/handoff.md` first for where the game stands, then `docs/design.md` for the design and `README.md` for what's built.

## Goals

- Make the challenge bigger, not harder. Cut out repetition and bookkeeping and keep the deduction. Err slightly toward too hard rather than too easy.
- The game should be playable with no words or text on the play screens. Anything with text (stats, settings) goes in the menu.
- The main target is an older iPhone, possibly an iPhone 11, in Safari or installed as a home-screen PWA.

## Repo and deploy

- GitHub: `amicklabs/huefield` (public), default branch `master`.
- Live at <https://huefield.amicklabs.com>. The Vercel project is `huefield` in the Amick Labs team. Every merge to `master` deploys to production automatically.
- Stack: TypeScript, Vite, PWA, no backend. Saves go in `localStorage`.

## Commands

- `npm ci`: install. Run it in every new worktree.
- `npm test`: vitest suite.
- `npm run build`: type-check and build to `dist`.
- `npm run dev`: dev server.
- `npm run check:swipe`: Playwright check of swiping, taps and placement in the Box view. Needs a build.
- `npm run screenshots`: phone screenshots into `docs/screenshots`.
- `npm run bench`: generator timing.

Playwright and browser runs must never open a window on Nathan's desktop. Run them headless or under `xvfb-run -a`, with `WAYLAND_DISPLAY` unset (`env -u WAYLAND_DISPLAY ...`). `vite preview` serves `dist`, so build before taking screenshots.

## How work is done

1. File a GitHub issue for the change.
2. Make a worktree at `~/Projects/huefield-worktrees/<branch>` from `origin/master`, and run `npm ci` in it.
3. Make the change. Keep `README.md` and `docs/design.md` in step with behaviour changes in the same PR.
4. Run `npm test`, plus `npm run build` and `npm run check:swipe` for UI changes. For visual changes, take phone-sized screenshots (414×896 and 375×667) and look at them before showing Nathan.
5. Open a PR that closes the issue. Merge it once checks pass: `gh pr merge <N> -R amicklabs/huefield --squash --match-head-commit <sha>`.
6. Confirm the merge went through before removing the worktree, then check that the Vercel production deploy is Ready.

Agent PR reviews are paused (see Nathan's global instructions), so the author checks their own work and merges.

## Things to keep in mind

- Nathan dictates. Read for what he meant, and ask if a name or choice could be a transcription error.
- He judges changes by screenshots. Show a screenshot for any visual change.
- Design decisions are his. When a request is ambiguous, offer a recommendation and ask, rather than guessing at a direction.
