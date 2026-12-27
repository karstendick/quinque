# Quinque

A five-tile deduction game for the browser. See [spec.md](spec.md).

Play it at https://karstendick.github.io/quinque/

Needs Node 22 or later. `.nvmrc` records the version CI uses, and `nvm use` picks it up.

```sh
npm install
npm run dev     # add `-- --host` to open it from a phone on the same network
npm run build   # static files in dist/
npm run check   # types, lint, tests
npm run test:e2e   # the built app in real browsers; first run `npx playwright install chromium webkit firefox`
npm run bench   # bot strength against the figures in the spec, about a minute
```

## Deploying

When CI passes, GitHub Actions deploys to GitHub Pages: `main` to the address above, and each pull request's branch to a preview at `/quinque/preview/<branch>/`. Characters other than letters, numbers, `.`, `_` and `-` become `-` in the preview's address. Deleting the branch removes its preview.

Previews keep their saved games and settings apart from the live site's, and don't work offline. To build one locally, run `VITE_PREVIEW=some-branch npm run build`.
