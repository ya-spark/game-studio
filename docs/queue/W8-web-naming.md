# W8 Web shows games only: no Craft, Scout, Ranger, Champion, Mind, Ember or Presto wording

- Status (16 Dec 2026, 11:20 pm AEDT): STARTED and built in one push (steps 1 to 7 of the spec; step 8 browser tests run locally on a copy of the old builds, live check after the deploy). The owner said start. Open: the workflow input text patch `docs/specs/web-naming-workflow.patch` (owner approval; nothing depends on it).
- What was built: `games.yaml` builds y0 y7 y11 p1 p2 (+ `legacy`), `make_catalog.py` (routes.json, sitemap.xml, robots.txt, one card per game), `serve-static.cjs` router (+ `serve-static.test.cjs`), `build_game.sh` to `/_b/<id>/` with `--pwa-strategy=none` and `web_names.py`, deploy and plan scripts, overlay (absolute addresses, catalog from `/catalog.json`, `replaceHash` keeps the address, no app name in titles or menu), landing and trail, cookie `amc_year` mirror (`progress.js` and an injected page script that also reloads once on a band change), redirect page, kill-switch service worker at the old paths.
- Rule for Cloudflare (owner, 16 Dec): game pages and the year pick must not be cached: bypass cache for HTML (every game address, `/learn/`, `/`) or vary on the cookie `amc_year`. The server already sends `Cache-Control: private, no-cache` and `Vary: Cookie` on game addresses. Add to the Cloudflare setup step.
- Found while testing: `history.replaceState(null,'','#/x')` resolves against `<base href>` and moves the address bar to `/_b/<id>/`; `replaceHash` now builds the full path. Also `'../'` and `'../catalog.json'` in the overlay were relative to the build folder; they are absolute now.
- Not verified here (no Flutter in this session): the Dart overlay compiles in CI only; the Dart changes are string edits.
- Owner rule: on the web there is no Craft, Scout, Ranger, Champion, Mind, Ember or Presto wording; it is all games under the web. Applies to page text, titles, "From ..." labels, the how-to-play and rules text, loading screens, catalog cards, error screens, build labels visible to players, and links that show an app name (`/scout/`, `/ember/`).
- Open for discussion: how the URLs look (one address per game, e.g. `/<game>/`), the one shared year/topic flow behind them, what the version badge shows, how the apps' own names stay only in the store apps (iteration 4).
- Links: `docs/queue/W7-web-game-layout.md`, `games-web/site/index.html`, `games-web/scripts/make_catalog.py`, `games-web/overlay/*`.

## Owner answers (16 Dec 2026, in session)
1. Addresses: ONE ADDRESS PER GAME, e.g. `/memory-match/` (year and topic chosen inside). The old app addresses (`/scout/`, `/ranger/`, `/champion/`, `/ember/`, `/presto/`) keep working and redirect to the new ones.
2. Year and topic: the visitor picks the YEAR ONCE (buttons 0 to 12), it is remembered in the browser and shared by every game; the topic defaults to the next unknown one, with the topic chip to change it, as now.
3. Build label (bottom-left commit codes): KEEP AS IS (it has no app names).
4. Puzzle games (Sudoku, Solitaire, Block Puzzle, Mahjong, Merge, Wingy and the rest, now on Ember and Presto): SAME LIST, OWN ADDRESSES (e.g. `/sudoku/`). The visitor never sees Ember or Presto.

## Spec written (16 Dec 2026, AEDT)
Address map, year cookie mirror (server picks the build by year), redirects, ads.txt, sweep list, deploy changes, risks, tests and steps are in `docs/specs/web-naming.md`. Open questions: `/learn/` address, brand name "Active Mind Craft" stays, repo names in build-info.json, Cloudflare HTML caching. Needs owner approval for one workflow text edit.

## Settled in the spec (was open)
- Which build serves `/memory-match/` for a given year (the learning games come from three builds with different year bands; the router must pick by year) and how the puzzle games are served (their builds have no years).
- Redirect rules and canonical links for ads and search; `ads.txt` and the AdSense meta tag stay at the root.
- Wording sweep of page text, titles, "From ..." labels, how-to-play and rules text, loading and error screens, catalog cards (list of strings to change).
