# Work queue (tracker)

Tracker: one line per item (under 20 words), detail in `docs/queue/<item>.md`. Times AEDT (UTC+11). Read `docs/DECISIONS.md` and `docs/issue-drafts/README.md` first. Layout changed Sun Nov 22 14:24:47 AEDT 2026.

## How to use this file
- When an item changes, edit its own file in `docs/queue/` and its one line here (same commit, AEDT time). Dated detail goes at the top of `docs/QUEUE-LOG.md`; full item text in `docs/FEATURE-SPECS.md`; decisions in `docs/DECISIONS.md`.
- Keep each line under 20 words. Full procedure: [HOW-TO-USE](queue/HOW-TO-USE.md). Folder guide: [README](queue/README.md).

## Standing rules (never break)
- No release, tag, version bump or store upload.
- No secrets, keystores or AdMob IDs. Web AdSense ids and slots: edit freely; ask the owner only to create or delete ad units (owner, 2026-11-22).
- Nothing for Play Console, AdMob, prices or Cloudflare (owner only). The VPS web deploy by pin push is allowed (owner, 2026-11-22).
- Checks (analyze, format, tests, ad-safety) are not a gate: log failures, still push (owner, 2026-11-22).
- App games are PAUSED (owner, 2026-11-22): no changes to `apps/*`, no R2, no K1 for apps. Web work only.
- Do not touch the three old games' code (their workflows now call the shared ones, like every game).
- No living beings in the games (owner, 2026-11-22): no people or animals as characters or in art; toys, robots, shapes, objects.
- Content packs beyond Years 0 to 12 maths and English: the owner says when.
- Issues come from `yaseengem` only.

## Loop (`/run-queue`; detail: [LOOP](queue/LOOP.md))
- State: OFF (owner, 17 Dec 2026: leave the hourly loop off). Recurring task `trig_01LytVbHGqXbL6UeHP4pPLtT` stays disabled. No timers are running (21 Dec 2026; the hourly checks were turned off). Start a new session from [SESSION-HANDOFF](queue/SESSION-HANDOFF-2026-12-21.md).
- One live session works the queue in sub agents; nothing in the backlog starts until the owner says start.

## Status board

| Item | Status | Next |
|---|---|---|
| [Year 9 maths content](queue/y9-content-build.md) | 96 topics built, hidden, 28 Dec AEDT | Owner: switch on |
| [Craft apps: buy a year, no ads](queue/craft-year-purchases.md) | Built, pushed 26 Dec 3 am AEDT | Owner: Play products, phone test |
| [Android phone apps 2.0.0 (games-phone)](queue/games-phone.md) | All 8 apps ready at 2.0.0 | Upload to testing, Mind AdMob ids, phone test |
| [Fire TV (Vega OS) games, then Android TV](queue/fire-tv-vega.md) | 8 apps pushed on both, 25 Dec 1:30 am AEDT | Owner tries TV builds |
| [Public site and child-safe ads](queue/web-ads-landing.md) | Ads on 24 Dec 7:55 pm AEDT | Owner: AdSense approval, Auto ads off |
| [Exam desk: exam-style practice test, Year 7](queue/exam-desk.md) | DEV; own plum look and wording pushed 26 Dec AEDT | Owner tries with ?show=dev |
| [My stars: progress by difficulty panel](queue/progression-design.md) | LIVE 24 Dec 5:32 pm AEDT | Owner looks at My stars |
| [Student report: active time chart, completions, every answer](queue/student-report.md) | LIVE at /report; date/week picker pushed 21 Dec 8:46 pm AEDT | Owner review; answer given not recorded for Learn and some games |
| [Progression design: easy, medium, hard per activity](queue/progression-design.md) | Design written 19 Dec 2026 2:30 AM AEDT; play modes added 2:45 AM AEDT; owner answers and pass rule confirmed 19 Dec 2026 (AEDT); needs-teaching mark recorded 19 Dec 2026 (AEDT); option-count and true/false rules recorded 19 Dec 2026 (AEDT) | Awaiting owner review (open: needs-teaching details, lessons for new activities) |
| [Web shell: Auto select, dialog, panel, phone menu, versions](queue/web-shell-auto-select.md) | LIVE 19 Dec 2026 (AEDT): deployed (pin d614b73 and later); local browser tests only | Check on real phones when the owner tests |
| [Auto select per game, difficulty ticks, hard-set difficulty](queue/auto-select-per-game.md) | LIVE for Learn and Door runner; fixed difficulty honoured, cleared harder greys lower ones (21 Dec 6:45 pm AEDT) | Owner picks the next game to rework (Bridge builder, Domino chain, Flash review, Judge bot, Word grid) |
| [Door runner rework: no hearts, rush, zap, pause, results, art, animations](queue/door-runner-touch-nextup.md) | LIVE; runner is now Cubo the number cube with stunts, deployed 21 Dec 7:20 pm AEDT | Owner plays and sends changes on Cubo |
| [Next game to rework with the Door runner rules](queue/next-game-rework.md) | QUEUED 21 Dec 2026 6:05 pm AEDT (owner) | Owner picks the game and says start |
| [Cloudflare and longer caching](queue/cloudflare-caching.md) | QUEUED 21 Dec 2026 6:05 pm AEDT (owner: later) | Owner says when; owner/VPS side |
| [Fast start: a game loads one activity first](queue/fast-start.md) | LIVE 24 Dec 2026 3:20 am AEDT; files kept by the browser between games | Owner tries it on a phone |
| [Faster load: compression, Learn loads one year, one fetch](queue/web-shell-auto-select.md) | LIVE 19 Dec 2026 (AEDT): brotli/gzip in scripts/serve-static.cjs; Learn loads only the saved year; catalog read once | Cloudflare in front and longer caching are the owner/VPS side; measure after real use |
| [Learn lessons: content to read, not only questions](queue/LEARN-lessons.md) | LIVE 17 Dec; Lesson button above questions, every game, 23 Dec 5:50 pm AEDT | Year 7 English lessons later (owner, 18 Dec) |
| [Content editor at /editor (code in content-editor/)](queue/AMC-content-editor.md) | LIVE 26 Dec 3:58 am AEDT: manages all content | Owner signs in and checks screens |
| [Y7 maths for a weak Year 7 student](queue/Y7-maths.md) | Batches 1 to 3 LIVE 16 Dec 3:37 AM AEDT (8 new topics) | ALL LIVE 16 Dec: topic art, fractions, algebra, 8 items per type; game start art not done |
| [Content hierarchy: Strand, Outcome, Activity](queue/content-hierarchy.md) | Hierarchy file built 19 Dec 2026; status of every activity (live, staged, not built) is generated into game-content/docs/hierarchy/year-7.md by scripts/hierarchy_tables.py | Rerun the script after any pack change; five legacy live packs keep running beside their new act packs |
| [Year 8 maths content build](queue/y8-content-build.md) | LIVE 21 Dec 11:20 pm AEDT (owner: make Year 8 live): 85 activities, 12,319 questions | Owner reviews lessons; topic art and new figure kinds later |
| [Year 7 maths content build](queue/y7-content-build.md) | ALL 15 OUTCOMES LIVE 19 Dec; 13 old packs RETIRED, new Triangles pack (act_0009) merged and deployed 21 Dec 6:25 pm AEDT | Add content where a game plays too few items; owner reviews lessons |
| [Year 7 maths activity order](queue/content-hierarchy.md) | DONE 19 Dec 1:30 am AEDT | Order set in game-content topics.yaml from the 2013 book contents |
| [Curriculum alignment Y7, Y8](queue/curriculum-align-y7-y8.md) | DONE 19 Dec 2026 (AEDT); tables in game-content/docs/hierarchy | Owner reviews year flags and gaps in year-7.md, year-8.md |
| [Question buckets standard](FORMAT-CONSTRAINTS.md) | CONFIRMED 18 Dec (section 8) | Measure each game's real limits; then code change (needs Flutter) |
| [Year 7 maths strands vs official list](queue/Y7-maths-strands.md) | LIST WRITTEN 18 Dec; only Number checked (4 covered, 4 partly, 1 missing) | Check other strands against packs when owner says |
| [Game limits per game (Door runner, Balloon pop first)](queue/game-limits-door-balloon.md) | MEASURED 18 Dec (report ready); one game at a time | Owner reviews; then set each game's limits; rewrites wait |
| [Game qualification: states, qualification.yaml, hidden `?show=` switch](queue/game-qualification.md) | States renamed 23 Dec AEDT: Door runner prod; Flash review, Exam desk dev; others backlog. Rule applied everywhere 24 Dec AEDT | None |
| [Player avatars: 12 teen-friendly SVG avatars, random start, picker](queue/avatars.md) | ART DONE 2:58 AM AEDT 19 Dec: 12 SVG in game_core/assets/avatars, preview checked | Flutter session: register assets, chip and picker |
| [Door runner completion checklist (one game complete first; two players one after another)](queue/door-runner-complete.md) | SPEC AND CHECKLIST WRITTEN 2:45 AM AEDT 19 Dec; players are gamer+number tags (2:47 AM); named players' two-player answers count (2:48 AM); winner = doors passed (2:50 AM); two-player stars as normal (2:51 AM); switch = top-bar chip with avatar and tag (2:53 AM); status colours (3:04 AM); start fresh, no migration (3:05 AM); leaving midway counts, no winner (3:06 AM); Auto select starts next by itself after a Next up screen (3:08 AM); players never see Strand or Outcome (3:07 AM); Auto select by activity order, four achievements approved (3:09 AM); I know this is a plain tick, shown as Skipped (3:10 AM); needs Flutter | Owner answers 1 open question; Flutter session follows the order of work |
| [Dart plan: games declare constraint sets; Door runner portrait only](queue/dart-plan-limits.md) | PLAN WRITTEN 19 Dec (AEDT); no code, needs Flutter | Q1 answered 19 Dec AEDT (block only landscape and under 500 high); owner answers questions 2 to 6; Flutter session does steps 1 to 6 |
| [Games at the domain root + AdSense root files](queue/ROOT-DOMAIN-ADSENSE.md) | DONE; AdSense Verify ON HOLD (owner, 18 Dec) | Later |
| [W3 Web ads and browser-saved progress](queue/W3-web-ads-progress.md) | Progress store BUILT 12:37 PM 22 Nov; ads spec to write | Wait for owner AdSense ids; wire store to a web page |
| [W5 Browser notifications](queue/W5-notifications.md) | SPEC DRAFTED 1:56 PM 22 Nov; owner confirmed proposals 2:00 PM | Owner child-directed check, then says start |
| [W7 Web game layout: side panels](queue/W7-web-game-layout.md) | LIVE 17 Dec (side panels, score chip) | Right column waits for C9 |
| [W8 Web shows games only, no app names](queue/W8-web-naming.md) | DONE 17 Dec; patch applied, live | Text sweep of dialogs only if owner asks |
| [U3 Bridge builder (rewrite of the sum game)](queue/U3-bridge-builder.md) | Renamed bridge_builder, pushed 3:07 PM AEDT 22 Nov | Owner looks live, sends changes |
| [Trail look: Constellation](queue/TRAIL-constellation.md) | Web page built 1:05 PM 22 Nov; Flutter component pushed | Push when site is up, W3 progress store, then apps (iteration 4) |
| [W2 / W2.1 Landing page redesign](queue/W2-1-landing-redesign.md) | BUILT 2:50 AM 21 Nov, not browser-tested | Owner looks at `/games/`, then testing agent if wanted |
| [Topic list and order review](queue/TOPIC-LIST-REVIEW.md) | BACKLOG (owner deferred) | Review later; order lives in `game-content/topics.yaml` |
| [X2 AdSense](queue/X2-adsense.md) | ON HOLD (owner, 18 Dec); code in apps, switched OFF | Later: account, ids, privacy pages |
| [#148 Curriculum coverage](queue/148-curriculum-coverage.md) | PAUSED at Maths Year 3; Year 7 Number checked against official list 17 Dec | Rest of curriculum after a few Number-strand games are set (owner, 18 Dec) |
| [ACARA maths coverage audit](queue/ACARA-maths-audit.md) | AUDIT DONE 28 Dec 8:12 am AEDT | Owner approves fill plan |
| [Issue 10 purchase check on the VPS](queue/ISSUE-10-purchase-check.md) | WAITING on the owner | Owner sets up VPS and Cloudflare first |
| [Screenshots](queue/SCREENSHOTS.md) | LAST, at the very end | Do once, when the owner says (method in `docs/SCREENSHOTS.md`) |
| [R2 Rewrite earlier Craft apps and games](queue/R2-rewrite-craft-apps.md) | SPEC IN PROGRESS; parked (iteration 4) | Waiting for Figma result, apps' own screens, Constellation |
| [Done items](queue/DONE.md) | Finished items, including those moved 18 Dec | Detail in file |

## Cold storage (may or may not do later; nothing starts until the owner brings it back)

- [AR game (Crystal Scan)](queue/ar-game.md): plan written, shelved 23 Dec 2026.

## Backlog (nothing starts until the owner says start; detail: [BACKLOG](queue/BACKLOG.md))
- B-15 Question text moves on before feedback (Balloon pop, Shooter, True or false).
- B-18 Hide Remove ads and rewarded Continue on web game-over cards.
- B-20 Journey proposals (7 points in SCREEN-REVIEW): owner APPROVED all 7; points 1 to 7 built (3 W8, 6 W7, 1 2 7 site, 4 5 in-game 17 Dec 2026); left: grey topics with reason.
- B-21 Finish the lesson offer after a low quiz score (unfinished edits in games-web, needs Flutter; owner added 17 Dec 2026).
- B-05 Web bar overlap at 390 px; B-06 Bridge builder tile art; B-07 Figma art.
- Specs ready, waiting for start: W5, M8, W7, G-13c content.
- To discuss: W8 web naming (inside B-20), G-01..G-24 rewrites, Constellation wiring, U1 audit.

## Game rewrite list (owner, 2:00 PM AEDT 22 Nov)
- Reimagine, discuss, spec, build only on owner start; one game at a time. Rules: [GAMES-REWRITE](queue/GAMES-REWRITE.md).

| Game | Status |
|---|---|
| [G-01 Ball sort](queue/G-01-ball-sort.md) | BORING (review 22 Nov); not started |
| [G-02 Balloon pop](queue/G-02-balloon-pop.md) | not started |
| [G-03 Block puzzle](queue/G-03-block-puzzle.md) | Felt look shipped 26 Dec; closed testing upload next |
| [G-04 Blockfall](queue/G-04-blockfall.md) | not started |
| [G-05 Brick breaker](queue/G-05-brick-breaker.md) | BORING (review 22 Nov); not started |
| [G-06 Cloze fix](queue/G-06-cloze-fix.md) | not started |
| [G-07 Door runner](queue/G-07-door-runner.md) | not started |
| [G-08 Flash review](queue/G-08-flash-review.md) | not started |
| [G-09 Mahjong](queue/G-09-mahjong.md) | not started |
| [G-10 Memory match](queue/G-10-memory-match.md) | BORING (review 22 Nov); not started |
| [G-11 Merge](queue/G-11-merge.md) | not started |
| [G-12 Wind-up dash (was Runner)](queue/G-12-runner.md) | BUILT and live 23 Nov (factory 271c023, web b139dc7); owner checks it |
| [G-13 Domino chain (was Series builder)](queue/G-13-series-builder.md) | ON HOLD: owner is re-envisioning the game completely (18 Dec) | Wait for owner's new idea |
| [G-14 Shooter](queue/G-14-shooter.md) | BORING (review 22 Nov); not started |
| [G-15 Parcel train (was Snake)](queue/G-15-snake.md) | BUILT 7:55 PM AEDT 22 Nov (factory 3e710d3, web 01516e1); owner plays it live |
| [G-16 Solitaire](queue/G-16-solitaire.md) | not started |
| [G-17 Sort bins](queue/G-17-sort-bins.md) | BORING (review 22 Nov); not started |
| [G-18 Crane tower (was Stack tower)](queue/G-18-stack-tower.md) | HELD (owner: no new items, 12:20 AM 23 Nov); spec drafted 4:02 PM; owner answers 5 questions |
| [G-19 Sudoku](queue/G-19-sudoku.md) | not started |
| [G-20 Judge bot (was True or false)](queue/G-20-true-false.md) | BUILT 22 Nov (factory d422d24, web b139dc7); live; owner checks it |
| [G-21 Tug of war](queue/G-21-tug-of-war.md) | not started |
| [G-22 Wingy](queue/G-22-wingy.md) | EXCEPTION: stays as is, no face (owner, 18 Dec); not started | None |
| [G-23 Word builder](queue/G-23-word-builder.md) | BORING (review 22 Nov); not started |
| [G-24 Word grid](queue/G-24-word-grid.md) | not started |
| [G-25 Snake series (`snake_series`)](queue/G-25-snake-series.md) | NEW 22 Nov; living-snake art and title; own rewrite spec later |
| [G-26 Judge bot content](queue/G-26-judge-bot-content.md) | NEW 22 Nov; about 2 native true/false statements per topic; not started |

## Iteration 4: app games (parked, owner 2026-11-22)
- R2, K1 for apps, app screens, Constellation in apps, DR1 follow-ups; Issue 10, Play Console, AdMob, screenshots, old three games. Starts when the owner says. Active and Next lists: [NEXT-AND-ACTIVE](queue/NEXT-AND-ACTIVE.md).

## Waiting on the owner (full text: [WAITING-ON-OWNER](queue/WAITING-ON-OWNER.md))
- Game limits first, one game at a time; game rewrites wait for it (owner, 18 Dec). Review Door runner and Balloon pop results when in.
- ON HOLD (owner, 18 Dec): AdSense verification, Cloudflare caching, Year 7 English lessons, further editor work, Domino chain (re-envisioned).
- `noindex` header and accounts: owner asked why they are needed (answered 18 Dec).
- Rest of the curriculum after a few Number-strand games are set; all content work after that.
