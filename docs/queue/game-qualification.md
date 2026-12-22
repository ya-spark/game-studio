# Game qualification: which games are qualified for the question constraint sets (owner, 18 Dec 2026)

Status (21 Dec 2026, 11:05 pm AEDT): Door runner is `qualified` (owner: "Door runner testing is all complete.. So it should be open now"), so every player sees it on the homepage, in the Games menu and in "Also plays this topic"; all other games stay `not_yet`. Earlier status (19 Dec 2026, owner decision: DEFAULT NOW HIDES non-qualified games for players; web done, Dart part remains). Players with no `?show=` flag see only `qualified` games on the landing page (hero, grid, search), "My stars" (trail.html) and in `sitemap.xml`; until a game qualifies they see "New games are on their way. Check back soon." A hidden game's own address and build keep working. The rule lives in `games-web/site/visibility.js` (`PLAYER_DEFAULT = 'qualified'`, node test `site/visibility.test.js`). HOW TO PUBLISH A GAME: `python3 game-factory/scripts/qualification.py set <game> all qualified` (only after the checks below and the owner's yes), commit game-factory `main`, move the factory pin in games-web, rebuild/deploy (push the pin; `deploy-games-web`), then check the live list. Earlier status (19 Dec 2026, 12:30 AM AEDT): BUILT on the web list page; the in-game Dart part remains. Built: (1) `game-factory/registry/qualification.yaml` is the single source (one row per game and type: set, state, date, evidence); change it only with `python3 scripts/qualification.py set <game> <type|all> <state> [--set CS1] [--evidence TEXT]` (also `show`, `check`, `table`); (2) `games-web/scripts/make_catalog.py` writes each game's overall state (weakest over its types) as `state` in `catalog.json`; a catalog game with no factory match is `not_yet`; (3) the hidden `?show=` switch on the list page (`games-web/site/index.html`). The table below is generated: `python3 game-factory/scripts/qualification.py table --update-doc docs/queue/game-qualification.md` (prose above it is kept). Remains (needs Flutter, a later session): the in-game topic list and "Next game" in `games-web/overlay` (craft_shell.dart) must read the same state and follow the same flag. Also still ignoring the rule (Dart): the "This game plays these topics" list and "Next game" in `overlay/craft/lib/web_product/craft_shell.dart` and `overlay/common/.../web_state_model.dart`.

States
- `not_yet`: constraint sets not declared or not measured; the game keeps today's rules (old short/long size classes).
- `testing`: constraint sets declared and being checked; shown only with the hidden flag.
- `qualified`: all checks passed (declared sets measured at phone portrait, phone landscape and laptop; contract test at the set's smallest and largest items; browser check with real items and no page scroll; at least 20 qualifying questions for each activity (game on a topic) (owner, 18 Dec 2026); owner says yes).

Hidden switch (developer only; no button, label or mention for players): `?show=qualified`, `?show=testing`, `?show=notyet`, comma lists such as `?show=qualified,testing`, `?show=all`, `?show=reset`. Remembered in the browser (localStorage `amc.show`, dropped from the address after it is read). Chips "Under testing" / "Not yet qualified" on cards only while a flag is active; qualified games never show a chip. Default for players (owner, 19 Dec 2026): qualified only, no chips.

State (generated from `registry/qualification.yaml`; started 18 Dec 2026: Door runner under testing, all others not yet qualified)

<!-- qualification-table:start -->
| Game | Types (set) | State | Note |
|---|---|---|---|
| Door runner | multiple choice (CS1), series (CS1) | qualified | owner: testing complete (21 Dec 2026) |
| Balloon pop | multiple choice (CS1), number (CS1) | not_yet | measured with Door runner |
| Bridge builder | number (CS1) | not_yet |  |
| Memory match | pairs (CS1) | not_yet |  |
| Judge bot | multiple choice (CS2) | not_yet |  |
| Tug of war | multiple choice (CS2) | not_yet |  |
| Shooter | multiple choice (CS2), category (CS2) | not_yet |  |
| Domino chain | series (CS2) | not_yet | on hold, owner re-envisioning |
| Sort into bins | category (CS2) | not_yet |  |
| Word builder | word (CS2), fill gaps (CS2) | not_yet |  |
| Word grid | word (CS1) | not_yet |  |
| Cloze fix (Fill the gap) | fill gaps (CS3), multiple choice (CS3) | not_yet |  |
| Flash review | multiple choice (CS3), series (CS3), pairs (CS3), match (CS3), category (CS3), number (CS3), word (CS3), fill gaps (CS3) | testing | owner: moved to testing (21 Dec 2026) |
| Match the following | match (CS2) | not_yet | game still to build |
| Exam desk | multiple choice (CS3), number (CS3), fill gaps (CS3), category (CS3), series (CS3), pairs (CS3) | testing | new game, testing (owner, 22 Dec 2026) |
| Ball sort, Block puzzle, Blockfall, Brick breaker, Mahjong, Merge, Parcel train, Solitaire, Crane tower, Sudoku, Wind-up dash, Wingy | no question link | not_yet | no question type; qualification applies if a question link is added |
<!-- qualification-table:end -->