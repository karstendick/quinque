# Quinque

A five-tile deduction game for the browser. See [spec.md](spec.md).

Needs Node 22 or later. `.nvmrc` records the version CI uses, and `nvm use` picks it up.

```sh
npm install
npm run dev     # add `-- --host` to open it from a phone on the same network
npm run build   # static files in dist/
npm run check   # types, lint, tests
npm run test:e2e   # the built app in real browsers; first run `npx playwright install chromium webkit firefox`
npm run bench   # bot strength against the figures in the spec, about a minute
```
