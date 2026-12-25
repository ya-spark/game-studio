# Exam desk: an exam-style practice test (owner, 22 Dec 2026)

Update (26 Dec 2026, 3:05 am AEDT): after a look-alike check the theme is plum (was deep blue) and the end page has our own wording (game-factory 19c20ee, games-web f0e56c4). Keep NAPLAN out of the listing.

Status (22 Dec 2026, 10:32 pm AEDT): LIVE as a `dev` game (shown only with `?show=dev`), Year 7 maths only. The push run (51044955947) found nothing behind, so the Year 7 build was deployed by hand: run 51045998143 green (add_web_games added it, factory e2410fe, catalog 25 games). Live site not opened (owner rule).

Owner: "Create Exam desk. But style it as per Naplan view" (16 sample screenshots of an online school test), then "Ok go" to the Year 7 plan. Our own look and wording; no names, logos or questions of any real test body. No browser check (owner rule): checked with analyze, format and tests only.

## Three play flows (owner, 22 Dec 2026 late evening AEDT)

Owner: "We need one more type of flow in the game shell": **Practice** (the default), **Revise** and **Timed test**. "The timer never pauses.. till the end. and then closes the timed test" and scores it.
- Practice: Door runner rules (continuous questions, 8 of the last 10, no timer, only Next, feedback after each answer). Same stars and report as before.
- Revise: every web game; only completed activity and difficulty pairs; student picks activity and difficulty or Auto; 10 questions; feedback per answer; own stars and report section.
- Timed test: Exam desk only; length 10, 20, 30 or 45 minutes (8, 15, 20, 30 questions); activity and difficulty (or Auto) from completed work; timer never pauses; grid, Flag, Back; marked at the end; own report section.
- Exam desk: the non-calculator part is removed; the calculator shows only on questions with `calculator` (493 Year 7 items, `game-content/scripts/gen/mark_calculator.py`; decimal operations act_0026 and act_0027 left unmarked).
- Commits: game-factory 7e94f18, game-content 7e37ac7, games-web a5c0c34 and f6ea76d.
- Checks: game_core 545, exam_desk 48, all games pass; validate packs 0 errors; web tests 471 pass, the same 7 old failures, none new; local y7 web build succeeded. No browser check (owner rule).
- Below: the first version (20-question test, non-calculator part) is superseded by the above.

## What it is
- Game `games/exam_desk` in game-factory (spec: `games/exam_desk/docs/SPEC.md`). 20 questions (web shell `_roundSize`), any order: top bar (zoom, countdown 90 s per question with Hide time, "Question N of 20", question grid, read aloud, calculator), Back / Flag / Next, end page with Progress summary (answered, not answered, not read, flagged), Finish, score and a review with each explanation.
- First 30 percent (6 of 20) are the non-calculator part; they lock once passed.
- Answer styles: multiple choice (one or two answers), typed number with unit, drop-down gaps (cloze `choices`), tick grid (category), drag into order (series, also tap to place), match the pairs.
- No hearts, no coins; every answer reported at Finish (chosen, expected, timed out).
- Version 2 (not built): ruler, protractor, click a region, pictures into pattern gaps, split screen for reading passages.

## Content and schema
- game_core: optional `figure` on any item (lesson diagram kinds plus new `data_table`), two-answer mcq (exactly 2 of 4), cloze `choices`, `isExamOnly` (two-answer mcq or `figure.needed`) and `MiniGame.examItems`: exam-only items never reach other games. CSV columns `figure` and `choices`.
- game-content: 150 new Year 7 items (5 two-answer mcq and 5 drop-down cloze per outcome, 21 with a needed figure), figures on 112 existing items (text unchanged, every game still plays them). Generator `scripts/gen/gen_y7_exam.py`, checker `scripts/gen/check_y7_exam.py`.
- Limits: CS3 (question 300, explanation 250, options 4). Exam desk shows a large figure with a full CS3 question (the area scrolls).

## Web
- The apps are paused, so `games-web/scripts/add_web_games.py` adds the game to each Craft app copy at build time (dependency, `RegistryEntry(examDeskGame, minYear: 7, maxYear: 7)`, tile art). Rules text from `how_to_play_catalogue.dart`.

## Commits
- game-factory ba7c7d7, e7c72b2, 635bdfa, ae3b020, e2410fe. game-content 9318484, 008d0f1 (factory.lock). games-web 791ad1f.

## Checks
- game_core 544 tests pass; exam_desk 33 pass (including no overflow at 390x844, 844x390, 1280x720); all 24 games' tests pass; content `validate packs` 0 errors, `check_y7_exam.py` no errors.
- Web overlay tests on a Year 7 app copy: the same 7 failures as before the change (known: web_shell unsupported screen, domino_chain registry, rotation, struggle); none new.
- Pre-existing: `check_y7_o07.py` 4 "pack must be draft" errors; `test_qualification` 2 tests expected the old Door runner state (fixed 23 Dec).

## Open
- Content editor (`content-editor/lib/items.js`) does not know `figure` or `choices`: editing those items there fails until it learns them.
- Old outcome generators rebuild packs without these columns: run `gen_y7_exam.py` again after any of them.
- Owner to try it with `?show=dev` and say what to change.
