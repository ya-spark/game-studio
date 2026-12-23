# Learn at /learn/: lessons to read, not only questions

Update, 23 Dec 2026 5:50 pm AEDT: a Lesson button sits above the questions in Learn (all through the quiz) and in every game until the first answer (games-web 41b8be5, PR 3). Detail: `docs/QUEUE-LOG.md`.

Owner, 16 Dec 2026: "learn is just asking questions now. It should also have things like content to read, understand the topic, etc."

Status: WAVES 2 AND 3 BUILT 17 Dec 2026 (game-factory 12cc7e5, game-content b4287cf, games-web 38cdb5b): all 13 Year 7 maths lessons, 20 diagram kinds, topic page, Read the lesson again, Lesson updated dot. Deploy and live check in `docs/QUEUE-LOG.md`. Editor Lesson tab built 17 Dec 2026 (local, awaiting review/push; see docs/specs/content-editor.md). Not done: Year 7 English (step 7), diagram preview in the editor, app games (paused).

## Waves 2 and 3 done (17 Dec 2026)
- Diagram kit: 13 more kinds (fraction_circle, pie_chart, dot_plot, balance, tile_pattern, factor_tree, coord_plane, coins_notes, price_compare, spinner_dice, probability_bar, clock_face, rate_table), all in `game_core/lib/kit/lesson/lesson_diagram.dart` with their rules in `lesson_validator.dart` and a sample each. Hatch or labels on shaded parts, no living beings. A spinner sector of size n shows the n equal cuts. fraction_circle, clock_face and rate_table are built and tested but no lesson uses them yet.
- 6 new lessons (draft, live at once): algebra_intro, number_properties, data_displays, probability_experiments, plane_transformations, money_best_buys. `validate-lessons`: 13 lessons, 0 errors, 0 warnings. `check_lesson_maths.py`: 33 examples, 0 problems.
- Flow: `TopicLessonPage` (kit), topic page on the web at `#/topic/<subject>/<year>/<topic>` and from the small Lesson button in each topic-list row; the "Lesson updated" dot (bar Lesson button, list row, topic page) when the version is newer than the one read; "Read the lesson again" on the web's Round finished page when the last round was under 60 percent right (the web uses the app's own quiz summary, which is frozen, so the button is on the shell's page, not the summary). Template (apps paused, so in no app yet): same button on the quiz summary, Lesson button and dot on `DsTopicCard`, topic page after the first visit in the Study tab.
- Tests: game_core lesson validator and diagram tests (all 20 kinds), topic page test, template quiz, card and lesson tests, 5 new web shell tests. Web shell: the same 4 older failures, no new ones.
- Decision to confirm with the owner: spec 4.1 and 4.2 disagree (topic page vs quiz directly on later visits). Built as: first visit lesson, later visits from a Study tab card show the topic page; on the web the quiz still opens directly and the topic page is reached from the list row or a `#/topic/` link.

## Wave 1 done (steps 1 to 4 of the spec, 7 of 13 lessons)
- Step 1 format and checker: `game_core` `lesson.dart`, `lesson_validator.dart`, `content_cli validate-lessons` (and `validate` runs it), limits in `format_limits.dart`, `*.lesson.json` skipped as a pack in the CLI, `game-content/scripts/stage.py` and `games-web/scripts/merge_game_content.py`. Tests: `lesson_validator_test.dart` (24), `merge_game_content` Python test, `check_lesson_maths.py` (16 worked examples re-computed).
- Step 2 diagram kit wave 1: number_line, fraction_bar, grid_array, shape_dims, angle, bar_chart, ratio_blocks (`game_core/lib/kit/lesson/`). Theme colours, hatch on shaded parts, no living beings. No golden PNGs yet (smoke tests at 390 and 844 wide, light and dark; looked at in Chromium).
- Step 3 lesson screen: `LessonScreen` in game_core (cards, dots, Skip, Back/Next, steps revealed one at a time, stacked fractions, arrow keys), template Study tab flow (lesson first once, `onOpenLesson` for the quiz), `LessonState` in `ChildProgress` (`lessons`, shape stays v:1). Web: `CraftShell` shows the lesson first with Skip, a Lesson bar button, `#/lesson/<subject>/<year>/<topic>`, lesson state in `amc.state` (`lessons`), the last card sets the question count. Index entries get `lesson: {path, sha256, size}`.
- Step 4/5 lessons live in game-content `packs/maths_7_<topic>/*.lesson.json` (status draft, live at once): integer_operations, fractions_ratios, decimals_percentages, angles_triangles, ratio_rates, area_perimeter_time (area and perimeter only), statistics_basics.
- Browser checks (Playwright Chromium on a local web build of the y7 app copy with the real overlay): 390x844, 844x390, 1280x720, no page scroll; first visit shows the lesson, Skip saved `lessons` and the second visit opened the quiz; a full read to the end saved `v:1`, `l:6` and started the quiz.

## Waiting / not done (wave 1 list, now mostly done: see above)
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
