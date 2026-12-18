# Game qualification: which games are qualified for the question constraint sets (owner, 18 Dec 2026)

Item: record each game's state, then build (1) `game-factory/registry/qualification.yaml` as the single source (one row per game and type, state, date, evidence), (2) the web catalog script reading it, (3) the hidden `?show=` switch on the games list. Nothing is built yet; this file is the record until the yaml exists, then it is generated from it. Build starts only when the owner says start (needs Flutter and a catalog script change).

States
- `not_yet`: constraint sets not declared or not measured; the game keeps today's rules (old short/long size classes).
- `testing`: constraint sets declared and being checked; shown only with the hidden flag.
- `qualified`: all checks passed (declared sets measured at phone portrait, phone landscape and laptop; contract test at the set's smallest and largest items; browser check with real items and no page scroll; at least 20 real items fitting the set on each listed topic (owner, 18 Dec 2026); owner says yes).

Hidden switch (developer only; no button, label or mention for players): `?show=qualified`, `?show=testing`, `?show=notyet`, comma lists such as `?show=qualified,testing`, `?show=all`, `?show=reset`. Remembered in the browser. Chips "Under testing" / "Not yet qualified" on cards. Default for players still to decide.

State on 18 Dec 2026 (owner: Door runner under testing, all others not yet qualified)

| Game | Types (proposed set) | State | Note |
|---|---|---|---|
| Door runner | multiple choice (CS1), series (CS1, rolling window) | testing | measuring with Balloon pop (agent, 18 Dec) |
| Balloon pop | multiple choice (CS1), number (CS1) | not_yet | measured with Door runner |
| Bridge builder | number (CS1) | not_yet | |
| Memory match | pairs (CS1) | not_yet | |
| Judge bot | multiple choice (CS2) | not_yet | |
| Tug of war | multiple choice (CS2) | not_yet | |
| Shooter | multiple choice (CS2), category (CS2) | not_yet | |
| Domino chain | series (CS2) | not_yet | on hold, owner re-envisioning |
| Sort into bins | category (CS2) | not_yet | |
| Word builder | word (CS2), fill the gaps (CS2) | not_yet | |
| Word grid | word (CS1) | not_yet | |
| Cloze fix (Fill the gap) | fill the gaps (CS3), multiple choice (CS3) | not_yet | |
| Flash review | every type (CS3) | not_yet | |
| Ball sort, Block puzzle, Blockfall, Brick breaker, Mahjong, Merge, Parcel train, Solitaire, Crane tower (stack_tower), Sudoku, Wind-up dash, Wingy | no question link | not_yet | no question type; qualification applies if a question link is added |
| Match the following | match (CS2) | not_yet | game still to build |
