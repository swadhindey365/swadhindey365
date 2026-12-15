# Setup

1. Put this project at the root of the public GitHub profile repository named `swadhindey365`.
2. Add your own portrait at `profile/avatar.jpg` (JPG). The current generated preview deliberately uses an `S` monogram until that file exists.
3. Install the pinned Node.js dependencies with Node.js 22:

   ```bash
   npm install
   ```

   This resolves the full transitive `package-lock.json` from the exact direct versions in `package.json`.
4. Fetch live GitHub profile data and render the README/cards:

   ```bash
   GITHUB_TOKEN=YOUR_TOKEN npm run build
   ```

   On Windows PowerShell, set `$env:GITHUB_TOKEN="YOUR_TOKEN"` before running `npm run build`.
5. Review `README.md` and `profile/cards/`, then commit and push them yourself.

Without `GITHUB_TOKEN`, `npm run fetch` exits successfully and `npm run render` uses clearly labelled sample metrics. It never fabricates repository names. Once the GitHub API fetch succeeds, the Projects section is populated with your four most recently updated public, non-fork repositories.

The GitHub Actions workflow uses the built-in `GITHUB_TOKEN`, refreshes daily, supports manual runs, and runs when `profile/` changes (excluding generated `profile/cards/`). It stages only the generated README/cards and any regenerated lockfile. Nothing is pushed by this local build.

Edit profile details, the about commit messages, interests, stack, and links only in `profile/config.json`. The portrait is a separate image asset at `profile/avatar.jpg`.
