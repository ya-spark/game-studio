# W7 Web game layout: side panels around every game

- Status: BUILT 4:34 PM AEDT 17 Dec 2026 (owner started 16 Dec). games-web d6c8939, game-factory a2ff663 (in e2d4226). Live check result in `docs/QUEUE-LOG.md`. Right column stays empty until C9; stars per game and a level text are not reported by any game yet.
- Earlier: SPEC DRAFTED 2:54 PM AEDT 22 Nov (`docs/FEATURE-SPECS.md` section W7).
- Owner decisions: on a wide web window every game sits in the middle; the LEFT panel shows stars, achievements and the coin count (NOT year and topic) and a link to My stars; the RIGHT panel is one ad slot (labelled placeholder until the owner sends AdSense slot ids and does the child-directed check C9). Applies to ALL games, including Wingy and Blockfall (they no longer use the whole screen). On narrow windows and phones both panels are hidden: the game is full width with a small strip for stars and coins above it. Built once in the shared web shell in games-web, not in each game.
- Open: 4 owner questions at the end of the W7 spec (hide point 1100 px, derived achievements, empty right column until C9, panels on list pages).
- Links: `docs/queue/M8-rung-opening-coins.md` (coins), `docs/queue/W3-web-ads-progress.md`, `docs/queue/TRAIL-constellation.md`, `docs/FEATURE-SPECS.md`.

## Owner answers 22 Nov ~3:10 PM AEDT
- Questions 1 to 3 (1100 px breakpoint and 1000 px column, the six derived achievements, empty right column with no placeholder until C9): owner said "your choice" = the spec's proposals stand.
- Question 4 (do the list pages get the panels): the web must NOT show the app names (Craft, Scout, Ranger, Champion, Mind, Ember, Presto) in any wording; to a visitor it is all just games under the web. Same layout for every page; see item W8 (web naming, to discuss).

## Known shell bug (found 22 Nov ~3:15 PM AEDT by the Bridge builder fix)
- At 390 px wide the web bar's Rules button overlaps the Game menu button (`games-web/overlay/common/lib/web_product/web_bar.dart`). Not fixed; fold into W7 step 1 (shell work) or fix on the owner's say.

## Owner change 4:05 PM AEDT 22 Nov: left panel order (all games)
- The left panel shows scores in two levels, in this order: (1) OVERALL (course level: the child's year across all games: total stars, topics lit, coins, achievements, link to My stars), then (2) THIS GAME (game level: best score, stars and level or course progress of the game being played).
- Needs a source of both numbers: overall comes from `amc.progress.v1` (topic stars) and the coin count; game level from `amc.best.<gameId>` and the game's own stars. Wording of "course" to confirm with the owner (my reading: the whole year's course of topics, not a game's own courses such as Parcel train's).
- Applies to every game through the shared web shell; no game draws it. Start with W7.

## Owner change 4:10 PM AEDT 22 Nov: game-level score highlighted in the game screen
- The game-level score (this game's score, best, stars) must be clearly highlighted on the game screen itself (a prominent score chip in the play area, not only in the left panel). Panel keeps overall first, then game.
- Needs a shared score chip in game_core's frame/chrome so every game gets it; each game's SPEC says which numbers it shows. Check no overlap with the keys row at 390 px. Part of W7 start; owner to confirm placement (top centre?).

## Built 4:34 PM AEDT 17 Dec 2026
- Files: `games-web/overlay/common/lib/web_product/web_shell_layout.dart` (layout, `WebGameHost`, panel, strip), `web_progress_view.dart` (numbers, achievements), `web_rules.dart` (RulesGate wraps every game; phone bar icons, B-05), `site/panel.js` (list page), game_core `kit/layout/game_score.dart`.
- Owner confirmations used: chip top centre, one line, `Score N · Best N · stars`; left panel two blocks, overall first; right column empty.
