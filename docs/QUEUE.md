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

## Loop (`/run-queue`, started 10:35 AM AEDT 22 Nov 2026; detail: [LOOP](queue/LOOP.md))
- State: STOPPED (owner, 1:30 AM AEDT 23 Nov; hourly trigger disabled). Deadline: 10:30 PM AEDT Mon 23 Nov 2026. Recurring task `trig_01LytVbHGqXbL6UeHP4pPLtT` at :20 each hour; disable at the deadline.
- Current: 1:10 AM AEDT Mon 23 Nov: all in-progress items finished and deployed (all five sites on games d422d24, web b139dc7). No new items started. Waiting for the owner's thorough check.
- Iteration 3 = web games and site; iteration 4 = app games (parked).

## Status board

| Item | Status | Next |
|---|---|---|
| [Learn lessons: content to read, not only questions](queue/LEARN-lessons.md) | Waves 2 and 3 built 17 Dec: 13 lessons, 20 diagram kinds, topic page, read again; live check in log | Owner reads the lessons; editor Lesson tab; Year 7 English |
| [Content editor at /editor (code in content-editor/)](queue/AMC-content-editor.md) | Moved to content-editor/ 17 Dec 5:15 pm AEDT; pull-and-publish, no VPS token; not deployed | Owner: run deploy-editor, make /etc/amc/auth, add Caddy route; publish-content-edits to go live |
| [Y7 maths for a weak Year 7 student](queue/Y7-maths.md) | Batches 1 to 3 LIVE 16 Dec 3:37 AM AEDT (8 new topics) | ALL LIVE 16 Dec: topic art, fractions, algebra, 8 items per type; game start art not done |
| [Question buckets standard](FORMAT-CONSTRAINTS.md) | DRAFT 18 Dec 2:40 AM AEDT (section 8) | Owner confirms thresholds; then per-game plan, then code change |
| [Games at the domain root + AdSense root files](queue/ROOT-DOMAIN-ADSENSE.md) | DONE; waiting on AdSense Verify | Owner picks Meta tag option, clicks Verify; noindex removal needs owner yes |
| [W3 Web ads and browser-saved progress](queue/W3-web-ads-progress.md) | Progress store BUILT 12:37 PM 22 Nov; ads spec to write | Wait for owner AdSense ids; wire store to a web page |
| [M8 Rung opening by purchase or ad, coins](queue/M8-rung-opening-coins.md) | DROPPED for the web (owner 16 Dec: no coins) | None for the web; apps later (iteration 4) |
| [W5 Browser notifications](queue/W5-notifications.md) | SPEC DRAFTED 1:56 PM 22 Nov; owner confirmed proposals 2:00 PM | Owner child-directed check, then says start |
| [U2 Owner change list (22 Nov 1:20 PM)](queue/U2-owner-change-list.md) | Items 1, 2, 3 DONE; item 4 dropped | None open |
| [W7 Web game layout: side panels](queue/W7-web-game-layout.md) | BUILT 4:34 PM AEDT 17 Dec 2026 (games-web d6c8939, game-factory e2d4226); LIVE checked (run 49984750252) | Right column waits for C9 |
| [W8 Web shows games only, no app names](queue/W8-web-naming.md) | Live 16 Dec 11:45 pm AEDT; workflow text patch awaits owner | Owner approves patch; text sweep of dialogs |
| [U3 Bridge builder (rewrite of the sum game)](queue/U3-bridge-builder.md) | Renamed bridge_builder, pushed 3:07 PM AEDT 22 Nov | Owner looks live, sends changes |
| [Trail look: Constellation](queue/TRAIL-constellation.md) | Web page built 1:05 PM 22 Nov; Flutter component pushed | Push when site is up, W3 progress store, then apps (iteration 4) |
| [K1 Keyboard play (web)](queue/K1-keyboard-play.md) | MOSTLY DONE, live 11:11 AM 22 Nov | Owner plays on a real keyboard; apps get it in iteration 4 |
| [W6 Games-first web flow](queue/W6-games-first-flow.md) | DONE, live 3:27 PM 21 Nov | Owner opens `/games/` and reports |
| [DR1 Door runner rewrite](queue/DR1-door-runner.md) | DONE, live at /games/scout/ 4:39 PM 21 Nov | Owner tries it live and on a device; Ranger and Champion copy later |
| [SH1 One copy of the games](queue/SH1-shared-games-package.md) | STEPS 1 TO 6 DONE, live 22 Nov | None open |
| [W2 / W2.1 Landing page redesign](queue/W2-1-landing-redesign.md) | BUILT 2:50 AM 21 Nov, not browser-tested | Owner looks at `/games/`, then testing agent if wanted |
| [Topic list and order review](queue/TOPIC-LIST-REVIEW.md) | BACKLOG (owner deferred) | Review later; order lives in `game-content/topics.yaml` |
| [X2 AdSense](queue/X2-adsense.md) | Code in apps (#165), switched OFF | Owner steps later: account, ids, privacy pages |
| [#148 Curriculum coverage](queue/148-curriculum-coverage.md) | PAUSED since 12 Nov at Maths Year 3 | Resume with `@claude Please continue` on #148 when owner says |
| [Issue 10 purchase check on the VPS](queue/ISSUE-10-purchase-check.md) | WAITING on the owner | Owner sets up VPS and Cloudflare first |
| [Screenshots](queue/SCREENSHOTS.md) | LAST, at the very end | Do once, when the owner says (method in `docs/SCREENSHOTS.md`) |
| [R2 Rewrite earlier Craft apps and games](queue/R2-rewrite-craft-apps.md) | SPEC IN PROGRESS; parked (iteration 4) | Waiting for Figma result, apps' own screens, Constellation |
| [Done items](queue/DONE.md) | 23 items finished (hosting, W1, M6, M7, R1, T1-T7, SH1 steps) | Detail in file |

## Backlog (nothing starts until the owner says start; detail: [BACKLOG](queue/BACKLOG.md))
- B-01 Bridge builder: Space selects, not pause. DONE 3:40 PM AEDT (factory 756700c); other games' Space review open.
- B-02 Bridge builder: slots 4/5 after selection. DONE 3:40 PM AEDT (unused slots now laid planks); cause guessed, owner to confirm.
- B-03 Domino chain build: DONE 4:05 PM AEDT 22 Nov (factory 37470d7, web ca5245a); owner to look; overlay edits done 7:26 PM AEDT.
- B-04 Unsupported-topic screen: done 3:38 PM AEDT 22 Nov (games-web c7f0ee1); year buttons, topics first, keys; widget tests not run.
- B-09 Every button has a shortcut key and shows it. DONE 8:10 PM AEDT 22 Nov; audit in queue/B-09 file.
- B-10 Bridge builder: obvious start. DONE 3:40 PM AEDT (big Start, Enter / Space shown).
- B-11 Game review: boring games list (owner 3:30 PM AEDT 22 Nov); done, see GAME-REVIEW.
- B-12 Journey and screens review: clear, interesting screens from selection to play; done.
- B-13 Empty games: DONE 4:15 PM AEDT (games-web 0dd9128); content still missing for Word grid, Memory match, Sort bins, Word builder, Fill the gap.
- B-14 `/trail.html` 404 live (My stars): DONE 4:00 PM AEDT; deploy copies all top-level files.
- B-15 Question text moves on before feedback (Balloon pop, Shooter, True or false).
- B-16 Enter bugs: how-to dialog, Door runner Start, Merge hints, Runner jump key. DONE 8:10 PM AEDT 22 Nov.
- B-17 Clipped letters (Word builder) and digits (Sudoku) under key hints; "1-4 tile" hint. DONE 8:10 PM AEDT 22 Nov.
- B-18 Hide Remove ads and rewarded Continue on web game-over cards.
- B-19 Wingy hero is a moth: replaced in G-22 rewrite.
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
| [G-03 Block puzzle](queue/G-03-block-puzzle.md) | not started |
| [G-04 Blockfall](queue/G-04-blockfall.md) | not started |
| [G-05 Brick breaker](queue/G-05-brick-breaker.md) | BORING (review 22 Nov); not started |
| [G-06 Cloze fix](queue/G-06-cloze-fix.md) | not started |
| [G-07 Door runner](queue/G-07-door-runner.md) | not started |
| [G-08 Flash review](queue/G-08-flash-review.md) | not started |
| [G-09 Mahjong](queue/G-09-mahjong.md) | not started |
| [G-10 Memory match](queue/G-10-memory-match.md) | BORING (review 22 Nov); not started |
| [G-11 Merge](queue/G-11-merge.md) | not started |
| [G-12 Wind-up dash (was Runner)](queue/G-12-runner.md) | BUILT and live 23 Nov (factory 271c023, web b139dc7); owner checks it |
| [G-13 Domino chain (was Series builder)](queue/G-13-series-builder.md) | BUILT 4:05 PM AEDT 22 Nov (factory 37470d7), web overlay done 7:26 PM; owner answers 3 questions, G-13c content |
| [G-14 Shooter](queue/G-14-shooter.md) | BORING (review 22 Nov); not started |
| [G-15 Parcel train (was Snake)](queue/G-15-snake.md) | BUILT 7:55 PM AEDT 22 Nov (factory 3e710d3, web 01516e1); owner plays it live |
| [G-16 Solitaire](queue/G-16-solitaire.md) | not started |
| [G-17 Sort bins](queue/G-17-sort-bins.md) | BORING (review 22 Nov); not started |
| [G-18 Crane tower (was Stack tower)](queue/G-18-stack-tower.md) | HELD (owner: no new items, 12:20 AM 23 Nov); spec drafted 4:02 PM; owner answers 5 questions |
| [G-19 Sudoku](queue/G-19-sudoku.md) | not started |
| [G-20 Judge bot (was True or false)](queue/G-20-true-false.md) | BUILT 22 Nov (factory d422d24, web b139dc7); live; owner checks it |
| [G-21 Tug of war](queue/G-21-tug-of-war.md) | not started |
| [G-22 Wingy](queue/G-22-wingy.md) | not started |
| [G-23 Word builder](queue/G-23-word-builder.md) | BORING (review 22 Nov); not started |
| [G-24 Word grid](queue/G-24-word-grid.md) | not started |
| [G-25 Snake series (`snake_series`)](queue/G-25-snake-series.md) | NEW 22 Nov; living-snake art and title; own rewrite spec later |
| [G-26 Judge bot content](queue/G-26-judge-bot-content.md) | NEW 22 Nov; about 2 native true/false statements per topic; not started |

## Iteration 4: app games (parked, owner 2026-11-22)
- R2, K1 for apps, app screens, Constellation in apps, DR1 follow-ups; Issue 10, Play Console, AdMob, screenshots, old three games. Starts when the owner says. Active and Next lists: [NEXT-AND-ACTIVE](queue/NEXT-AND-ACTIVE.md).

## Waiting on the owner (full text: [WAITING-ON-OWNER](queue/WAITING-ON-OWNER.md))
- Decide whether `/appgames` gets version info too.
- Scout: docs (Door runner, Balloon pop coin-locked) or code (free; only Tug of war locked)?
- AdSense account, approval, then Families check go-ahead (M8, W3).
- Review how-to-play text, content packs and each app's `docs/SPEC.md`.
- Listen to the M4 sound packs.
- Decide what replaces coins and whether they survive reinstall.
- Turn off the `noindex` header when the site is public.
- Accounts and setup: AdSense, Play Console, AdMob, Play Games, trademark, Cloudflare, VPS, tokens, `CI_ENABLED`.
- Say when to resume #148 (stays paused).
- Block Puzzle: what replaces the paid coin packs.
