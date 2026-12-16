# W8 Web shows games only (spec)

Status: spec written 16 Dec 2026, nothing built. Owner says "start" to begin. Item file: `docs/queue/W8-web-naming.md`.
Scope: `games-web` (site, overlay, scripts, `games.yaml`), `scripts/serve-static.cjs`, `scripts/plan-games-web.sh`, `scripts/deploy-games-web.sh`, the deploy workflow's path list. No `apps/*` change (paused); the app repos keep their names and only the web copy is re-labelled at build time.

## Owner answers (16 Dec 2026)
1. One address per game, `/memory-match/`. Old `/scout/ /ranger/ /champion/ /ember/ /presto/` keep working and redirect.
2. The visitor picks the year once (buttons 0 to 12); remembered in the browser; shared by every game. The topic still defaults to the next one not mastered, with the topic chip to change it.
3. Build label (bottom-left commit codes) stays as is.
4. Puzzle games go in the same list with their own addresses. Craft, Scout, Ranger, Champion, Mind, Ember, Presto never appear on the web.

## 1. How it works today (what changes)
- `games.yaml` has 5 builds: `ember`, `presto` (family mind, puzzles, no years), `scout`, `ranger`, `champion` (family craft, same games, three apps with different year bands and difficulty via `levelForYear`). Each is built to `/<slug>/` and the slug, the app title ("Mind Ember", "Craft Scout") and `build-info.json` are visible.
- Every Craft build plays every year (packs merged by `merge_craft_content.py` and `merge_game_content.py`), so the three builds differ only in app config: level and difficulty for the year, display name, Learn defaults. The catalog (`make_catalog.py`) links a game as `<buildslug>/#/play/<id>` and `<buildslug>/#/game/<id>`.
- The browser state is `localStorage['amc.state']` (year, topics, last, byGame), on the one origin, so it is already shared across every path. Nothing about it changes.

## 2. Design: public address is the game, builds are internal
- Builds move to internal, neutral paths: `/_b/<id>/` with ids `y0` (current scout, Years 0 to 6), `y7` (ranger, 7 to 10), `y11` (champion, 11 to 12), `p1` (ember), `p2` (presto). `games.yaml` keeps `app:` and `family:` and gets `id:` (internal) and a `years: [lo, hi]` band; `slug:` becomes the build id, and a new `games:` section (or `games.json`, generated) holds the public list.
- The public address `/<game>/` is not a folder: `serve-static.cjs` answers it by sending the `index.html` of the right build (same bytes, its `<base href="/_b/<id>/">` already in it, so assets load from `/_b/<id>/`). The address bar stays `/<game>/#/play/<id>...`. No client redirect, no flash.
- Which build, for the game address:
  - Puzzle game (block-puzzle, blockfall, sudoku, solitaire, ball-sort, mahjong, merge in `p1`; wingy, snake, bricks, stack, runner in `p2`): fixed build, no year.
  - Learning game (all Craft ids, see the table): by year from the cookie `amc_year` (a copy of `amc.state.year`, written by `progress.js` and the Flutter state on every year change; value 0 to 12, `Path=/; Max-Age=1y; SameSite=Lax`, no personal data): 0 to 6 -> `y0`, 7 to 10 -> `y7`, 11 to 12 -> `y11`. No cookie (first visit): `y0`; the year gate then asks.
  - Why a cookie and not the hash: the server never sees the `#` and `localStorage`. The cookie is the only value the server can read; `localStorage` stays the source of truth and the cookie is rewritten from it on every load of any page.
- Year changed inside a game, or a link carries another year (`#/play/x/maths/9/money`) that is outside this build's band: the shell sets `amc_year` and does `location.reload()` once (guard: a sessionStorage flag so it cannot loop). The page is then served by the right build at the same address. Keep the topic and game in the hash.
- Learn (Quick quiz) gets the address `/learn/` (neutral word, band by year like any learning game). The Game menu lists it first as today.
- Cache: `Cache-Control: no-cache` already; add `Vary: Cookie` on the learning-game addresses so no proxy or CDN serves the wrong band. Caddy does not cache today; check Cloudflare (owner) does not cache HTML.

## 3. Address map
Slug = game id with `_` -> `-`, unless the title differs (then the web title wins, owner rule "folder, package and id are its name"). Title text comes from the catalog.

| Public address | Build by year | Hash route inside the build | Old route aliases kept |
|---|---|---|---|
| `/learn/` | y0 / y7 / y11 | `#/learn[/subject/year/topic]` | `#/quiz/...`, `#/play/quick_quiz` |
| `/door-runner/` | y0 / y7 / y11 | `#/play/door_runner` | `runner`, `presto #/game/runner` (WebLink) |
| `/balloon-pop/` | by year | `#/play/balloon_pop` | |
| `/memory-match/` | by year | `#/play/memory_match` | |
| `/sort-bins/` | by year | `#/play/sort_bins` | |
| `/domino-chain/` | by year | `#/play/domino_chain` | |
| `/word-builder/` | by year | `#/play/word_builder` | |
| `/judge-bot/` | by year | `#/play/judge_bot` | `true_false` (scout name) |
| `/cloze-fix/` | by year | `#/play/cloze_fix` | |
| `/bridge-builder/` | by year | `#/play/bridge_builder` | `equation_builder` |
| `/word-grid/` | by year | `#/play/word_grid` | |
| `/shooter/` | by year | `#/play/shooter` | |
| `/block-puzzle/ /blockfall/ /sudoku/ /solitaire/ /ball-sort/ /mahjong/ /merge/` | `p1` | `#/game/<id>` | |
| `/wingy/ /snake/ /bricks/ /stack/ /runner/` | `p2` | `#/game/<id>` | `snake` -> `parcel_train`, `runner` -> `wind_up_dash` (WebLink renames; public slugs follow the final web titles) |

The table is generated, not hand-kept: `make_catalog.py` writes `games[]` with `{address, title, kind, playableYears}` and also `routes.json` (address -> build ids by band, hash id) next to `catalog.json`; `serve-static.cjs` reads `routes.json` at start. The id list above is today's; a new game is added to `games.yaml` only.
Name clash to check before building: puzzle `runner` (p2) vs learning `door-runner`, and `stack` / `shooter`: confirm each slug is unique across the two families (the generator fails the build on a duplicate).
Cross-address switching: the Game menu in a build opens `webGameUrl` = `/<address>/#/...` (was `../<slug>/#/...`). Every game address works for every year because every Craft build holds all games; a Craft game with no topic in the year is hidden from the list as today (B-13).

## 4. Year storage and sharing
- One blob `amc.state` (unchanged, `v:1`). `year` is one number 0 to 12 for all games. Year buttons 0 to 12 (existing chip) are the only way to set it; asked once on the first learning game (`askYear` in `site/index.html`, the year gate in `craft_shell.dart`). Puzzle games never ask.
- New: cookie `amc_year` mirror (section 2). `progress.js` `setYear` and the Dart `WebState.year` setter both write it; the landing page and every build rewrite it on load if `localStorage` has a year and the cookie differs.
- Topic default: unchanged (`defaultTopic`: next topic of the year not known; chip changes it; `byGame` remembers per game).
- Year gate on a hash link with a year: the address year wins for the view and is not saved unless the visitor chooses it (existing rule in `craft_shell.dart`).
- No localStorage migration: the key and shape stay, so existing visitors keep their progress.

## 5. Redirects and canonical links
- Old addresses are served by the same router, not by a plain 301, because the hash (`#/play/memory_match`) is invisible to the server:
  - `/scout/ /ranger/ /champion/ /ember/ /presto/` return a tiny static page (`redirect.html`, no app names in it, `<meta name="robots" content="noindex">`, `<link rel="canonical" href="/">`) with a script mapping the hash to the new address: `#/play/<id>[/..]` or `#/game/<id>[/..]` -> `/<address-of-id>/#/play|game/<id>[/..]` (use the alias table for renamed ids); `#/learn...` or `#/quiz...` -> `/learn/#/learn...`; no hash -> `/`. Use `location.replace` so Back works.
  - Also an HTTP 301 for any old path with no hash that a crawler can see: `/scout/`, `/ranger/`... -> `/` (they are indexed as the landing today? treat as non-game pages). Old `/<build>/build-info.json` and `/<build>/minigames.json` keep answering (internal checks, `plan-games-web.sh`) until the planner reads `/_b/<id>/build-info.json`.
  - Old `/games/<slug>/` paths (basePath was `/games` before 2026-11-22): same page; check the Caddy file for a legacy route.
- Canonical: the router injects `<link rel="canonical" href="https://activemindcraft.com/<address>/">` into the served `index.html` of every game address (the same build is the same page whatever the year, so one canonical). The landing page canonical is `/`. Add `sitemap.xml` (landing, `/learn/`, every game address; generated by `make_catalog.py`) and `robots.txt` with the sitemap line. Old addresses are not listed.
- Social tags (`og:title`, `twitter:title`, `apple-mobile-web-app-title`, `description`): rewritten per game at serve time from `routes.json` titles (section 6).

## 6. ads.txt and AdSense
- `/ads.txt` stays a root file (copied from `site/ads.txt` by `deploy-games-web.sh`, line 86; the partial-deploy copy `find ... -maxdepth 1 -type f` keeps it). The router must look up real files first and treat only unknown single-segment names as game addresses. Reserved, never game slugs: `ads.txt robots.txt sitemap.xml catalog.json routes.json trail.html learn _site _b index.html build-info.json favicon.ico`.
- `<meta name="google-adsense-account" ...>` and the `adsbygoogle.js` script stay in `site/index.html` (root). Test that they are still in the served `/` after the change. In-game ad slots (if any, owner's Ads rule) live in the overlay; the ad `client` id is unchanged. If the games should be indexed for AdSense review, each game page needs the meta tag too: add it to the injected head in the router (public id, not a secret).
- `Vary: Cookie` and the cookie are functional; mention in the privacy text if one exists (owner's side; AdSense consent is not changed by this item).

## 7. Sweep list: where the forbidden wording shows today
Found by grep over `games-web` and the app web folders (build copies them). Words: Craft, Scout, Ranger, Champion, Mind, Ember, Presto. Not touched: the studio name "Active Mind Craft" (brand, logo alt text, titles) is the site's name and stays; confirm in Open questions.
1. `apps/*/web/index.html`, `web/manifest.json`: `<title>`, `og:title`, `twitter:title`, `apple-mobile-web-app-title`, `description`, manifest `name` and `short_name` ("Craft Scout Games", "Mind Ember Games", ...). Fix in `build_game.sh` (python patch of the temp copy, like `loading_logo.py`), per game title at serve time (section 5). Descriptions also say "with stars and a shop" and "one cosy app": rewrite for the web ("Maths and English games" / "Calm puzzle games").
2. `overlay/*/lib/web_product/main_web.dart`: `title: cfg.displayName` (the app's name is the MaterialApp title and the browser tab title and the Game list title in the Mind shell, `GameList(title: cfg.displayName ...)`). Replace by the game title (or "Games").
3. `overlay/craft/lib/web_product/craft_shell.dart:445`: `from: widget.services.config.displayName`; `overlay/mind/.../main_web.dart:208`: `from:`. Drop `from` for the web (remove the `from` field in `CatalogGame` / `web_catalog.dart` and `make_catalog.py` "from").
4. `overlay/common/lib/web_product/web_bar.dart:153`: menu subtitle `'Puzzle, ${from}'` and craft `from` -> subtitle becomes "Puzzle" or the subject ("Maths and English"), never a build name. Game-menu section names: "Craft games"/"Mind games" comments and any visible group label (check `web_bar.dart` 108 to 160).
5. `site/index.html`: ids and comments only (`craftBody`, `mind`...) are not visible; visible: `<title>`, `h1` use the brand name (stay). Cards: `g.from` if shown as the card caption and the sort/section "Puzzles" label are fine. Replace card links `<slug>/#/play/<id>` by `/<address>/`. `bandCraft()` reads `cat.craft` slugs/titles (Learn target): becomes the band table by year in `routes.json`; `learnHref` -> `/learn/`.
6. `site/trail.html`: reads `cat.craft`; same change (My stars). Title "My stars | Active Mind Craft" stays.
7. `scripts/make_catalog.py` output: `from`, `craft[].title`, `slug` fields are data the page may show; remove `from` and `craft[].title` from the public catalog and keep internal ids only in `routes.json`.
8. Loading screen: the app's `#loading` block shows "<family> Games"; `loading_logo.py` already replaces it with the brand logo and "Getting ready..."; verify the removed text and the `<title>` (set per game).
9. How-to-play text (`overlay/common/lib/web_product/web_rules_data.dart`, generated by `sync_rules.py` from `game_rules.dart` and `how_to_play_catalogue.dart`): grep found no forbidden word in the current text (only "from the tray" etc.). Add a check to `sync_rules.py` that fails on the seven words so a later app text cannot bring one in; also check `web_rules.dart` dialog title.
10. Error/empty screens: "no questions" screen text and "all done" in `craft_shell.dart`; no-checkout error page of `serve-static.cjs` `indexPage()` (the plain list of games lists build slugs: replace with the game list or "Games"); 404 body.
11. `deploy-games-web.sh` / workflow output lines (CI log only, not visible to players): leave.
12. Test files with scout/presto URLs (`overlay/craft/test/web_state_test.dart`, `web_catalog_test.dart`): update to new addresses; they are not shipped.
13. `README.md` of games-web and `docs/` mention the old structure: update after the build.
Final automated check: crawl every served page and JS/JSON text (not minified code identifiers) for the seven words, case-insensitive, whole word; allowed: brand "Active Mind Craft" and `build-info.json` (`"app":"ya-spark/game-craft-preteen"`, keep, or hide: see Open questions).
Build label: unchanged, but `build-info.json` is read by the planner; its `slug` key becomes the internal id.

## 8. Deploy and server changes
Studio side (no owner action):
- `scripts/serve-static.cjs`: add the router (reserved names, `routes.json` lookup, cookie band pick, canonical/og injection, 301 for old addresses, `redirect.html`, `/_b/<id>/` static serving with the existing 404 and `Cache-Control` rules). The container already serves the whole site at `/` (config `gamesWeb.basePath: "/"`, port 7080).
- `games.yaml` + `build_game.sh`: build id and `BASE_HREF=/_b/<id>/`; `deploy-games-web.sh` builds into `web/_b/<id>/`; the partial deploy keeps `_b/*` and the landing files (extend the `seed` copy: it replaces `web/<slug>` today).
- `plan-games-web.sh`: read `/_b/<id>/build-info.json` (and fall back to the old path during the move); ids in the workflow's `workflow_dispatch` input description change.
- `.github/workflows/deploy-games-web.yml`: no path change needed (same pins); update the input text. Changing workflows is outside the queue-loop authorization, so the owner approves this one edit with "start".
- `make_catalog.py` writes `routes.json`, `sitemap.xml`, `robots.txt`.
Owner side (VPS Caddy, `cloud-deploy` repo): none expected, because Caddy already forwards `/` (all paths) to `127.0.0.1:7080` after 22 Nov. To confirm: no Caddy rule still sends `/games/*` or `/scout/*` elsewhere and nothing in front caches HTML (Cloudflare "Cache Everything" would break the cookie pick; Cache Rule bypass for HTML if so). If the owner prefers Caddy to own redirects, the redirect table is also exported as `redirects.caddy` text, but the router in `serve-static.cjs` is the single place by default.

## 9. Risks
- Flutter base href vs address: a build served at `/memory-match/` with `<base href="/_b/y0/">`. Service worker: Flutter registers `flutter_service_worker.js` relative to base, scope `/_b/y0/` does not control `/memory-match/`; offline caching of the shell is lost or the registration warns. Mitigation: run with `--pwa-strategy=none` (web has no install need) and delete old service workers from `/scout/` etc. (the old pages may have a worker caching the old shell: serve a self-unregistering worker file at the old `flutter_service_worker.js` paths).
- `Uri.base.pathSegments` in `currentWebSlug()` assumed the build slug is the last path segment: it will now be the game address. Replace with a `<meta name="amc-build" content="y0">` or the `build-info` id; `webGameUrl`, `webLearnUrl`, Learn band choice and "keep this game on screen" all depend on it.
- Cookie lost or blocked: falls back to `y0` and the reload guard stops after one try; the game still plays (difficulty from the band only). Show nothing wrong to the visitor.
- Hash links shared before: covered by the redirect page; a link with `#/play/...` to a game that moved band keeps working.
- SEO: old addresses were indexed; the 301 and the redirect page pass them on within weeks. AdSense: pages must keep content; the landing and game pages keep the meta tag.
- Same-slug family clash (section 3) and the reserved word list.
- Reload on year change loses the game in progress: only happens when the year crosses a band (6 to 7, 10 to 11); ask nothing, but save nothing extra (games do not keep mid-round state today).
- Partial deploy of one build id leaves others on the old shape: deploy all five in the first run (workflow_dispatch with empty list).
- `build-info.json` carries `app` repo names ("game-craft-preteen"). Technically visible to anyone who opens the file, not to players; kept for the planner.

## 10. Test plan
Unit: `node site/progress.test.js` (cookie mirror, year 0 to 12); Dart tests (`web_state_test`, `web_catalog_test`, `web_shell_test` updated to addresses); a Python test for `make_catalog.py` (unique slugs, every Craft id and every puzzle id mapped, reserved words refused); a Node test for the router (year cookie to build id for 0, 6, 7, 10, 11, 12, none; reserved names; old addresses; canonical injected; `ads.txt` served as a file).
Browser (Playwright Chromium, local `scripts/run.sh` plus the router, then the live site after deploy), at 390x844, 844x390 and 1280x720, screenshots looked at, `scrollHeight <= innerHeight`:
1. `/` list: no seven words in the visible text or in `title` attributes; cards link to `/<game>/`.
2. `/memory-match/` with no state: year gate asks once; pick Year 3 -> `y0` build, game plays a round; address stays `/memory-match/`.
3. Set Year 9 in the bar: reload happens once, `/memory-match/` now served by `y7` (check meta build id and `build-info.json` request path), no loop; topic default is the next not mastered; Year 12 -> `y11`.
4. Open `/sudoku/` and `/wingy/` (puzzle, no year, no year chip), then open `/shooter/` from the Game menu: year kept.
5. Old addresses: `/scout/#/play/memory_match` lands on `/memory-match/#/play/memory_match`; `/ember/#/game/sudoku` -> `/sudoku/#/game/sudoku`; `/presto/#/game/runner` and `/champion/#/learn/maths/11/..` -> right place; `/ranger/` -> `/`.
6. Text sweep: crawl all addresses at start and in each shell dialog (how to play, Rules, topic sheet, no-questions, all-done, 404, loading) and assert none of the seven words (case-insensitive, whole word) outside the brand name; tab titles and `og:title` per game.
7. `/ads.txt` content unchanged; `/` still has the AdSense meta and script; `canonical` per game; `sitemap.xml` lists only new addresses.
8. After the deploy: the live check required by CLAUDE.md (`build-info.json` shows the new `gamesCommit` and `gamesWebCommit`, at `/_b/<id>/build-info.json`), build label still bottom-left in each game.

## 11. Step order (each step is pushed and checked live)
1. `games.yaml` ids and bands, `make_catalog.py` (routes.json, sitemap, robots, no `from`), generator tests. Nothing visible yet.
2. `serve-static.cjs` router with the old layout still served (new addresses live in parallel; old paths unchanged). Node tests.
3. `build_game.sh` base href `/_b/<id>/`, `--pwa-strategy=none`, per-build meta id, title/manifest/og patch; deploy script keeps `_b/*`; `plan-games-web.sh` reads the new path. Full deploy of all five builds (needs the owner's workflow-text approval). Live check that the new addresses play.
4. Overlay: year cookie mirror (Dart and `progress.js`), band reload, `currentWebSlug` replacement, `webGameUrl`/`webLearnUrl` to `/<address>/`, remove `from`/`displayName`, menu subtitles. Update Dart tests.
5. Landing page and trail: links to the new addresses, band table from `routes.json`, Learn at `/learn/`.
6. Redirect page and 301s for the old addresses; remove old public paths once step 5 is live.
7. Wording sweep (list in section 7), `sync_rules.py` check, forbidden-word crawl test.
8. Browser test plan at three sizes, screenshots, report; update README and the docs.

## Open questions
1. Learn address: use `/learn/` for the Quick quiz entry (default in this spec). OK, or another word?
2. "Active Mind Craft" is the studio brand with logos and page titles: keep it (spec assumes yes), or must "Mind" and "Craft" go there too?
3. `build-info.json` has the repo names (`game-craft-preteen`) in a file players never see: keep for the deploy checks (default), or hash the ids?
4. Is anything in front of the VPS (Cloudflare) caching HTML? Owner to confirm, since the year cookie picks the build.
