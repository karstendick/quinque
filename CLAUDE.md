# Quinque

A five-tile deduction game for the browser. [spec.md](spec.md) is the source of truth for rules, behavior and design, and [README.md](README.md) lists the commands.

This is a solo personal project. Don't suggest branch protection, required checks or other team process.

## Before you finish

- Run `npm run check` (types, lint, tests) and `npm run build`, and report the real results.
- Update the tests for whatever you change, and `spec.md` when behavior changes.
- For anything visible, try it in a real browser in light and dark mode, at 594 × 368 (iPhone Duo closed, the narrowest screen), 726 × 340 (iPhone 17e, the shortest) and a desktop size. During a game, nothing may be cut off or scroll.
- Use a free port, and stop any server you start.

## Code

- `src/engine` is pure TypeScript with no React or browser APIs. `src/ui` is the app.
- `GameState` holds everyone's hidden numbers. In the app, only `src/ui/store.ts` and `src/engine/reviewSolo.ts` may use it. Everything that reasons or renders for a player works from a `PlayerView`. Lint enforces this, so don't loosen the rule to get around it.
- Avoid `as` casts and `must()`. Prefer types that make them unnecessary, and parse saved data field by field.
- Put the body of an `if`, `for` or `while` on its own line. Braces are optional for a single line.
- Use plain names that make sense without explanation, such as `TableReplay`, not `Fold`.
- Prefer a well-known library to writing your own version of something standard, such as random numbers.
- Don't add a file or constant for something used once or twice.

## Issues and pull requests

- One issue per branch and PR. Do what the issue lists and nothing more. Put new ideas in the PR description instead of building them.
- Open PRs as drafts, against `main`. Never merge or force push: Joshua reviews and merges.
- Say briefly what changed, how you checked it, and any decision Joshua should look at. Use "Closes #n" only if the whole issue is done.
- Several agents often work at once, each in its own worktree under `.claude/worktrees/`. Stay in yours, and keep edits to shared files small.
- The repo is public. Never name a published game, or quote its rules, in code, commits, issues or PRs.

## Screenshots

When a PR changes what the player sees, show the new behavior with screenshots in the description. Skip them when nothing visible changed.

1. Save a few PNGs in `docs/screenshots/<short-topic>/`. Pick the ones that show the change best, including dark mode or the smallest screens if they matter there.
2. Commit them on the PR's own branch. Never create a branch just for images.
3. Link each one by the full commit hash, so it shows before the PR is merged and keeps working after the branch is deleted:
   `https://raw.githubusercontent.com/karstendick/quinque/<commit>/docs/screenshots/<short-topic>/<name>.png`
4. If the look changes during review, replace the images and update the links.
