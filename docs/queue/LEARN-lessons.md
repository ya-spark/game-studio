# Learn at /learn/: lessons to read, not only questions

Owner, 16 Dec 2026: "learn is just asking questions now. It should also have things like content to read, understand the topic, etc."

Status: WAVE 1 BUILT 16 Dec 2026, 11:45 pm AEDT (game-factory 5662751, game-content 2857a2d, games-web 01f4656). Deploy and live check below.

## Wave 1 done (steps 1 to 4 of the spec, 7 of 13 lessons)
- Step 1 format and checker: `game_core` `lesson.dart`, `lesson_validator.dart`, `content_cli validate-lessons` (and `validate` runs it), limits in `format_limits.dart`, `*.lesson.json` skipped as a pack in the CLI, `game-content/scripts/stage.py` and `games-web/scripts/merge_game_content.py`. Tests: `lesson_validator_test.dart` (24), `merge_game_content` Python test, `check_lesson_maths.py` (16 worked examples re-computed).
- Step 2 diagram kit wave 1: number_line, fraction_bar, grid_array, shape_dims, angle, bar_chart, ratio_blocks (`game_core/lib/kit/lesson/`). Theme colours, hatch on shaded parts, no living beings. No golden PNGs yet (smoke tests at 390 and 844 wide, light and dark; looked at in Chromium).
- Step 3 lesson screen: `LessonScreen` in game_core (cards, dots, Skip, Back/Next, steps revealed one at a time, stacked fractions, arrow keys), template Study tab flow (lesson first once, `onOpenLesson` for the quiz), `LessonState` in `ChildProgress` (`lessons`, shape stays v:1). Web: `CraftShell` shows the lesson first with Skip, a Lesson bar button, `#/lesson/<subject>/<year>/<topic>`, lesson state in `amc.state` (`lessons`), the last card sets the question count. Index entries get `lesson: {path, sha256, size}`.
- Step 4/5 lessons live in game-content `packs/maths_7_<topic>/*.lesson.json` (status draft, live at once): integer_operations, fractions_ratios, decimals_percentages, angles_triangles, ratio_rates, area_perimeter_time (area and perimeter only), statistics_basics.
- Browser checks (Playwright Chromium on a local web build of the y7 app copy with the real overlay): 390x844, 844x390, 1280x720, no page scroll; first visit shows the lesson, Skip saved `lessons` and the second visit opened the quiz; a full read to the end saved `v:1`, `l:6` and started the quiz.

## Waiting / not done
- 6 lessons need kit waves 2 and 3: algebra_intro (balance, tile_pattern), number_properties (factor_tree), data_displays (pie_chart, dot_plot), probability_experiments (spinner_dice, probability_bar), plane_transformations (coord_plane), money_best_buys (coins_notes, price_compare); fraction_circle, clock_face and rate_table are also in waves 2 and 3.
- "Read the lesson again" on the quiz result (score under 60%), the topic page with "Read the lesson" and "Start the questions", the "Lesson updated" dot, and the Lesson button on topic cards: not built (the web bar Lesson button exists; the template quiz has `onOpenLesson`).
- App games stay paused: the template Study tab change is not in any app (apps/* untouched).
- Existing web shell tests: 4 fail before and after this change (unsupported screen and 1280x720 fit tests, Tug of war unlock); not caused by lessons.
- Editor Lesson tab (step 6) and Year 7 English (step 7).
- Owner to read each lesson and the look of the first one (spec step 4), then say whether to draft the rest as they are or change the shape.

Original ask kept below.

Today `/learn/` (Quick quiz) only asks questions. Wanted: for each topic, short content to read first so the child understands it (explanation, worked examples, then practice).

Open questions for the owner (ask one at a time):
1. Subjects first: ANSWERED (owner, 16 Dec 2026): Year 7 maths first (13 topics), then widen.
2. Shape: ANSWERED (owner, 16 Dec 2026): short explanation, worked examples, then try-it questions.
3. Writer: ANSWERED (owner, 16 Dec 2026): Claude drafts, owner edits in /editor.
4. Home: ANSWERED (owner, 16 Dec 2026): in game-content beside each topic, so /editor can edit it.
5. Art: ANSWERED (owner, 16 Dec 2026): flat diagrams drawn in code, no people or animals.

Links: W8 spec (`/learn/` address), content editor (`docs/queue/AMC-content-editor.md`).

Spec: `docs/specs/learn-lessons.md` (lesson file `packs/<id>/<id>.lesson.json`, `validate-lessons` checker, 20-kind diagram kit, card-style lesson screen, editor Lesson tab, 13 drafts, 7 steps). Next: owner says start; step 1 is the format and checker. Open questions in the spec (3): draft live or hidden until reviewed; first-visit lesson first or quiz first; people in English example sentences (later).
