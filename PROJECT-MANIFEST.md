# Swadhin GitHub Profile Cards — Project Manifest

This archive contains the project source and the generated SVG cards. Extract this folder, then copy its *contents* into the root of the GitHub profile repository `swadhindey365` after local testing.

## Included source and configuration

- `README.md` — generated profile README that references the cards.
- `package.json` — Node.js ES-module project and pinned direct dependencies.
- `package-lock.json` — npm lockfile starter; run `npm install` once on a machine with internet access to resolve and record the full dependency tree before committing it.
- `.gitignore` — excludes `node_modules/` and `profile/data/`.
- `profile/config.json` — editable profile details, timeline, stack, interests, links, and colors.
- `profile/fetch.mjs` — GitHub GraphQL data fetcher.
- `profile/render.mjs` — SVG card and README renderer.
- `.github/workflows/profile-cards.yml` — daily, manual, and source-change workflow.
- `SETUP.md` — local setup notes.

## Generated card assets included

`profile/cards/` contains 30 SVGs: 15 card types/positions in both light and dark variants, including header, about, interests, stack, stats, languages, streak, project heading/empty state, four social links, dividers, and footer.

All 30 SVGs parse as XML, and all 30 unique SVG paths referenced by `README.md` exist in this archive.

## Preview files included

- `preview.html` — local light/dark preview page.
- `preview.png` — rendered preview image.

## Created locally when you run the project (not included)

- `node_modules/` — created by `npm install`; intentionally not bundled.
- `profile/data/github.json` — created by the GitHub fetcher; ignored by Git so fetched account data is not committed.
- `profile/avatar.jpg` — add your own photograph here; it is not supplied in this archive.

## Before the first build

1. Add your photo at `profile/avatar.jpg`.
2. Open this folder in VS Code.
3. Run `npm install` (not `npm ci`) once. This resolves the dependencies and refreshes `package-lock.json` on your computer.
4. Set `GITHUB_TOKEN` in your local terminal and run `npm run build`.
5. Inspect the generated README and preview before committing.

Do not commit a personal GitHub token. The workflow uses the repository's built-in `GITHUB_TOKEN`.

## Notes about the current implementation

- The current renderer uses a JetBrains Mono-first CSS font stack, but does **not** yet subset and embed JetBrains Mono as base64 inside each SVG. `subset-font` is declared but not wired into the renderer yet.
- The current `package-lock.json` is a minimal starter rather than a fully resolved lockfile. Run `npm install` with internet access to resolve dependencies and create the full lockfile before the first commit. The archive has not been verified with `npm ci`.
- GitHub API data has not been fetched in this workspace. The initial project output therefore includes a projects-empty state and sample-labeled metrics until a local authenticated build succeeds.
