# Learn lessons at /learn/ (spec)

Status: spec written 16 Dec 2026, 11:00 pm AEDT. Nothing built. Owner says "start" to begin. Item file: `docs/queue/LEARN-lessons.md`.
Scope: `game-content` (lesson files, checker rules), `game-factory` (`game_core` lesson model and validator, template lesson screen and diagram painters), `games-web` (merge script, tests), `game-studio` (pins), and the editor (`docs/specs/content-editor.md`). No `apps/*` change (paused). The web shows no Craft, Scout, Ranger, Champion, Mind, Ember or Presto wording (W8, `docs/specs/web-naming.md`).

## Owner answers (16 Dec 2026)
1. `/learn/` (Quick quiz, address in `web-naming.md`) also has content to read and understand a topic, not only questions.
2. Year 7 maths first (13 topics live), then widen to other years and subjects.
3. A lesson is: short explanation, worked examples with steps, then try-it questions.
4. Claude drafts the text; the owner edits it in `/editor`.
5. Lesson text lives in `game-content` beside each topic's question pack, so the editor can change it and saves go live.
6. Art: flat diagrams drawn in code (number lines, fraction bars, grids, shapes). No people or animals, in the flat style of the games.

## 1. What exists today (inspected)
- `game-content/packs/<pack_id>/` holds `<pack_id>.csv` (source, `#meta` rows then 17 item columns), `<pack_id>.json` (built, `items[]`) and `<pack_id>.ids`. Pack id is `<subject>_<year>_<topic>`. Topics are listed once in `topics.yaml` (`maths: 7: {topic_id: Display name}`); the checker rejects anything not listed. `skills.yaml` is the three rungs per topic (`scripts/gen_skills.py`).
- Year 7 maths has 13 packs, one per topic: `integer_operations`, `fractions_ratios`, `algebra_intro`, `angles_triangles`, `statistics_basics`, `number_properties`, `decimals_percentages`, `ratio_rates`, `area_perimeter_time`, `probability_experiments`, `plane_transformations`, `data_displays`, `money_best_buys`. Each pack is more than 20 items for the newer batches (rungs split in thirds).
- `game_core/lib/engine/content/` has the model, `validator.dart`, `format_limits.dart` (prompt 300, explanation 250, option 150 chars) and `content_cli` (`from-csv`, `validate`, `pool`). The checker is one Dart tool, fetched at the commit in `game-content/factory.lock`.
- The Quick quiz screen is `template/flutter-game-template/lib/ui/quick_quiz_screen.dart` (mcq only, Game or Study mode). Topics are chosen from the Study tab (`tabs/study_tab.dart`, topic cards and the topic map `topic_map_view.dart`), the trail (`trail_screen.dart`) and, on the web, the Learn button in `games-web/site/index.html` (`learnHref()` builds `<build>/#/learn/<subject>/<year>/<topic>`). Nothing shows text to read before questions.
- `games-web/scripts/merge_game_content.py` copies every `packs/*/*.json` into each Craft build and adds an entry to `index.json` (sha256, size, `assets: []`). Anything that matches `*/*.json` is treated as a pack.
- Art kit in the template: `lib/ui/kit/ds_svg.dart` (`DsSvg`), `ds_art.dart`, `game_art_data.dart`, palette in `game_core/lib/kit/game_palette.dart`.

## 2. Lesson file: format and location
**Location:** `game-content/packs/<pack_id>/<pack_id>.lesson.json`, next to the pack. One lesson per topic pack. Year 7 maths gets all 13 in step 4; a pack with no lesson file works as today (no lesson step).
**Why JSON, not CSV:** a lesson is nested (blocks, examples with steps, diagram data); CSV cannot hold it and the editor already reads and writes JSON. Edited by hand only through `/editor`; there is no build step (no `.ids` file, no `from-csv`): the file is the source and the shipped copy.
**Glob rule (important):** `merge_game_content.py`, `merge_craft_content.py`, `stage.py` and `content_cli validate` read `packs/*/*.json` as packs. They must skip `*.lesson.json` (a one-line filter, tested), or a lesson is read as a broken pack.

```json
{
  "id": "maths_7_fractions_ratios.lesson",
  "pack": "maths_7_fractions_ratios",
  "version": 1,
  "lang": "en-AU",
  "title": "Fractions and ratios",
  "summary": "Parts of a whole, and comparing two amounts.",
  "readMinutes": 4,
  "sections": [
    { "type": "explain", "heading": "Parts of a whole",
      "text": ["A fraction names equal parts. In 3/4 the whole is cut into 4 equal parts and we take 3.", "..."],
      "diagram": { "kind": "fraction_bar", "data": { "parts": 4, "shaded": 3 }, "alt": "A bar cut into 4 equal parts with 3 shaded." },
      "keyTerms": [ { "term": "numerator", "meaning": "the top number: how many parts we take" } ] },
    { "type": "example", "heading": "Worked example",
      "problem": "What is 3/4 of 20?",
      "steps": [ { "text": "Cut 20 into 4 equal parts: 20 ÷ 4 = 5.", "diagram": { "kind": "fraction_bar", "data": { "parts": 4, "shaded": 0, "label": "5 each" }, "alt": "..." } },
                 { "text": "Take 3 of those parts: 3 × 5 = 15." } ],
      "answer": "15" },
    { "type": "tip", "text": "Check: 3/4 is a bit less than 20, and 15 is." },
    { "type": "try", "text": "Ready to try it?", "count": 5 }
  ]
}
```
- `sections` is an ordered list; the order is the reading order. Types: `explain` (heading, 1 to 4 paragraphs, optional diagram, optional keyTerms), `example` (problem, 2 to 6 steps, each with optional diagram, answer), `tip` (one short text: a common mistake or a check), `try` (exactly one, last: the hand-off to questions; `count` is how many to ask first, 3 to 8, default 5). Text is plain, with only `*bold*` inline for key words; no HTML, no links, no images by file.
- Numbers and fractions inside text: write `3/4` and `x² `; the screen sets simple fractions as a stacked fraction (a text token `{3/4}` is the one marker allowed; the checker validates the pair of numbers). Keep to this one marker.
- Spelling is Australian English (`en-AU`), as the packs.

## 3. Schema and checker rules (the editor validates the same)
Implemented in `game_core` as `lesson.dart` (model) and `lesson_validator.dart`, a new command `content_cli validate-lessons <packs>` (and `validate` calls it, so one command stays the gate). Errors stop a save; warnings do not. Error shape matches the editor's `{item, field, code, message}` (`item` is the section number).

Errors:
- `pack` names an existing pack folder, and the file name is `<pack>.lesson.json`; `id` is `<pack>.lesson`; `lang` is `en-AU`; `version` is an integer at least 1.
- `title` 3 to 60 chars; `summary` 10 to 120; `readMinutes` 1 to 10.
- 3 to 12 sections; at least one `explain`, at least one `example`; exactly one `try`, and it is last.
- Limits: heading 3 to 50; paragraph 20 to 320 chars; 1 to 4 paragraphs; a step 5 to 200 chars; `problem` 5 to 160; `answer` 1 to 40; tip 10 to 200; keyTerms 0 to 4, term 2 to 30, meaning 5 to 100; whole lesson at most 3500 chars of text (about 4 minutes at a child's reading speed).
- `diagram.kind` is one of the kit names in section 6; `data` passes that kind's own rules (ranges, lengths: each kind lists them); `alt` 10 to 140 chars and required whenever a diagram is present.
- No `{{`, no HTML tag characters (`<`, `>`), no URL, no control characters; text is not empty or only spaces.
- `{n/d}` tokens: both whole numbers, `d` 2 to 20.
- Banned words (the web must not show app names): Craft, Scout, Ranger, Champion, Mind, Ember, Presto (whole words, any case) in any text field. Also no living-being words in `alt` or diagram labels from a short list (person, boy, girl, man, woman, kid, child, dog, cat, bird, fish, horse, and similar), because art has no people or animals (a list in `format_limits.dart`; the sentence examples in lessons use objects, shapes, numbers, money, toys).

Warnings (shown, do not block):
- Reading level: average sentence over 18 words, or a word over 14 letters that is not in the lesson's `keyTerms` (a rough check, see section 9).
- A topic with a lesson but fewer than 8 questions, or no `explain` paragraph that mentions a `keyTerms` term.
- An example whose `answer` does not appear in the last step text.
- A lesson over 3000 chars.

Checker tests: a golden good lesson per kind, one bad file per rule, and the real 13 lessons all pass.

## 4. How a learner reaches a lesson
Today the topic list opens the quiz at once. New flow (the same on web and in the apps once unpaused; the web is built first):
1. **Topic card / topic map / trail node / Learn button** open the **topic page**, not the quiz. If the topic has a lesson, the page shows the topic name, a "Read the lesson" button (about N min), and "Start the questions" ("Skip the lesson" is the same button shown after the first visit, see 2). If no lesson exists, nothing changes: the quiz opens directly.
2. **First visit to a topic with a lesson:** the lesson opens first, with a clear "Skip to questions" text button at the top right (always visible, never hidden behind scrolling). **Later visits:** the quiz opens directly, and a small "Lesson" button (book icon) sits in the quiz top bar and on the topic card; one tap re-opens the lesson, and the back button returns to the quiz exactly where it was.
3. The lesson ends with the `try` section: a button "Try {count} questions". It starts the quiz on that topic (the existing Quick quiz, same pool, same Study mode behaviour). The quiz result page shows "Read the lesson again" when the score on the first try was under 60%.
4. Address: `/learn/#/learn/<subject>/<year>/<topic>` is the topic page; `/learn/#/lesson/<subject>/<year>/<topic>` is the lesson itself (so a link can be shared and the browser Back button works). The old `#/learn/...` links keep working (they land on the topic page). Hash routes only; no server change.
5. Only the Study tab and the Learn page use the new step. Games (Door Runner, Memory Match and the rest) are not changed: they ask questions in play and do not show a lesson. A Game-mode run never interrupts play with a lesson.
6. Keyboard and screen reader: the lesson is a normal scroll page with real headings, `Next`/`Previous` section buttons, and the diagram `alt` text is read. Test IDs (new, in `test_ids.dart`): `lessonScreen`, `lessonSkip`, `lessonNext`, `lessonPrev`, `lessonTry`, `lessonDiagram`, `topicLessonButton`, `quizLessonButton`.

## 5. Layout (390x844, 844x390, 1280x720)
No horizontal scroll at any size. A lesson page may scroll vertically (it is reading); the controls stay reachable. The page never uses a title bar of its own (factory rule: no title bar in a game): the host bar on the web shows "Learn". Sections are shown **one at a time** ("cards") with a slim progress dots row, not one long scroll, so a 12-year-old sees one idea at a time.
- **390x844 (phone portrait):** a single column, 16 px side gutter. Top: a thin row with a back arrow, the dots, and "Skip to questions". Middle: the section card scrolls inside itself (heading 22 px, text 17 px, line height 1.45), the diagram above the text at full width, height about 200 px. Bottom, fixed: `Back` and `Next` buttons (44 px tall, thumb reach). The last card's button reads "Try 5 questions".
- **844x390 (phone landscape):** two columns inside the card: the diagram on the left (about 45 percent, fills the height), the text on the right (scrolls inside if needed). The button row moves to the right column's bottom. The dots row and Skip share one slim line. No title strip, so the content gets about 330 px of height.
- **1280x720 (laptop):** the card is centred, at most 880 px wide, the same two-column split as landscape, text 18 px; `Back` and `Next` sit under the card; arrow keys move between cards and Enter presses the main button.
- Worked examples: steps appear one at a time with a "Show next step" button (a step list grows; earlier steps stay), so the child can try the step in their head first. The diagram for a step replaces the previous one (with a short fade; no motion when the system asks for reduced motion).
- Text uses the studio's existing type scale and theme tokens (light and dark), not new fonts. Contrast at least 4.5:1. Colour is never the only signal (shaded parts also have a pattern or a label).
- Browser check per CLAUDE.md: Playwright Chromium at these three sizes, screenshots looked at, `scrollHeight <= innerHeight` on the lesson page body (the card scrolls inside itself).

## 6. Diagram kit
Flat vector shapes drawn in code by Flutter `CustomPainter`s (so they stay crisp, follow the theme, need no image assets and add nothing to `assets/LICENSES.md`). The data is in the lesson file; the file never holds drawing code or image paths. One widget, `LessonDiagram(kind, data, alt)`, picks the painter; an unknown kind draws nothing and is a checker error. Colours come from the game palette tokens (a small set of 5: fill, accent, highlight, ink, guide). Shapes, numbers, coins and objects only; no people or animals.

Kinds needed for the 13 Year 7 topics:

| Kind | Draws | `data` (all validated) | Topics that use it |
|---|---|---|---|
| `number_line` | line with ticks, labels, marked points, optional arrows for a jump | `min`, `max`, `step`, `points[]`, `jumps[{from,to,label}]`, `showZero` | integer_operations, decimals_percentages, probability_experiments (0 to 1), fractions_ratios |
| `fraction_bar` | bar cut into equal parts with some shaded | `parts` 2 to 20, `shaded`, `label` | fractions_ratios, decimals_percentages |
| `fraction_circle` | circle cut like a pie | `parts` 2 to 12, `shaded` | fractions_ratios |
| `ratio_blocks` | two or three rows of equal coloured blocks | `rows[{count,label}]`, `perBlock` | ratio_rates, fractions_ratios, money_best_buys |
| `grid_array` | grid of squares, some shaded, with side labels | `rows`, `cols`, `shaded` (count or cells), `labels` | area_perimeter_time, number_properties (factors, multiples), decimals_percentages (100-square) |
| `shape_dims` | rectangle, triangle, parallelogram with labelled sides and a dashed height | `shape`, `sides[]`, `height`, `showArea`, `showPerimeter` | area_perimeter_time |
| `angle` | an angle between two rays with an arc and a label; angles at a point; a triangle with all three angles | `angles[]` (0 to 360), `labelStyle`, `triangle` | angles_triangles |
| `coord_plane` | four-quadrant grid, plotted points, optional polygon and its image | `range`, `points[]`, `polygon[]`, `image[]`, `mirrorLine` | plane_transformations |
| `bar_chart` | bars with axis labels | `categories[]`, `values[]`, `axisLabel`, `unit` | data_displays, statistics_basics |
| `dot_plot` | dots stacked above a number line | `min`, `max`, `values[]` (counts per number) | statistics_basics, data_displays |
| `pie_chart` | slices with labels | `slices[{label,value}]` | data_displays |
| `balance` | a two-pan balance with weights/blocks, for equations | `left[]`, `right[]`, `unknownLabel` | algebra_intro |
| `tile_pattern` | growing pattern of squares (term 1, 2, 3) | `terms[]` (counts), `showTable` | algebra_intro, number_properties |
| `factor_tree` | tree of boxes splitting a number into primes | `n` (auto-built) or `nodes[]` | number_properties |
| `coins_notes` | flat coins and notes (shapes with values) | `items[{value,count}]`, `total` | money_best_buys, decimals_percentages |
| `price_compare` | two product tags with price and size, and a per-unit line | `a{price,size,unit}`, `b{...}` | money_best_buys, ratio_rates |
| `spinner_dice` | a spinner of coloured sectors; a flat die face grid | `sectors[]`, `faces` | probability_experiments |
| `probability_bar` | 0 to 1 scale with words (impossible to certain) | `marks[]` | probability_experiments |
| `clock_face` | analogue clock with hands | `hour`, `minute`, `span` | area_perimeter_time (time) |
| `rate_table` | simple two-row table with an arrow multiplier | `rows[]`, `factor` | ratio_rates |

20 kinds; ship in three waves (step order, section 12) so the first lessons use only the first wave. Common rules: painters are pure functions of `data` so a golden-image test (one PNG per kind at 390 and 844 px wide) catches change; text on a diagram is at least 12 px; the diagram never draws an animal or person (the kit has no such shape); each kind has a `sample` in `kit/diagram_samples.dart` used by tests and by the editor's preview.

## 7. Progress and saved state
- Per profile and topic, saved in the existing progress blob (`amc.state` on the web, `byGame` neighbour, no new key): `lessonSeen` (the version number read to the end), `lessonSkipped` (bool), `lessonLastSection`. Written by the lesson screen through the existing `SaveService` interface (no vendor SDK in UI code).
- Rules: the first visit opens the lesson; "Skip" sets `lessonSkipped` and opens the quiz; finishing the last card sets `lessonSeen = version`. Later visits open the quiz directly. If the owner raises `version` in the lesson file, a topic shows a small "Lesson updated" dot; it does not force the lesson open again.
- A lesson being read counts for nothing in coins or mastery (the child is not rewarded for skipping or for reading). Topic mastery still comes from the questions only.
- Reading a lesson does not change which skill rung the questions come from.
- Old saves have none of these fields: missing means "never seen" and the shape stays `v:1`; no migration.
- The parent report (child_report) may later show "Lessons read: 6 of 13"; not in this spec.

## 8. How the editor edits lessons
Extends `docs/specs/content-editor.md`; no new login or server. Changes to that spec:
- **Pack view** gets two tabs: `Questions` (as written) and `Lesson`. The Lesson tab is a block editor on the same section list: add, remove, move up and down, same `Unsaved changes` banner and the same fixed validation panel (the same checker, `validate-lessons`, run by the server per save).
- Section forms: `explain` (heading, paragraphs list, diagram picker, key terms), `example` (problem, steps list with an optional diagram each, answer), `tip`, `try` (count). Counters show the limits (for example "212 of 320 characters").
- **Diagram picker:** choose a kind from a list; a small form for that kind's `data` (numbers and short lists, not JSON); a **live preview** drawn in the browser by a small JavaScript copy of each painter. Risk: two painters can drift (Dart and JS), so the preview is labelled "preview"; the real one is the Dart painter, and a golden test compares them for the sample of each kind (section 11).
- **Preview of the whole lesson**: a "Preview" button opens the lesson in the same card layout at phone and laptop width inside the editor (the JS preview, same text and diagrams).
- Saving: the same flow as questions: `PUT /packs/:id/lesson` with `{base, message, lesson}`; the server runs `validate-lessons` and the whole `validate packs`; only `packs/<id>/<id>.lesson.json` (one more allowed path) can change; the commit is as for questions; conflicts are answered 409 the same way.
- A **Questions here are linked** hint in the lesson tab: if a topic's `try` count exceeds its question count, the checker warns.
- The editor never creates a lesson for a topic that has none in v1 (a "Create a lesson" button writes an empty valid skeleton: 1 explain, 1 example, 1 try); topics and packs are not created either.
- History and Undo work on lesson files like any save.

## 9. Content plan: 13 lessons for Year 7 maths
- **Writer:** Claude drafts all 13, one topic per commit, each from the pack's own questions (the lesson must teach what the questions test; the draft lists which question ids it prepares for). Order: integer_operations, fractions_ratios, algebra_intro, decimals_percentages, angles_triangles, ratio_rates, area_perimeter_time, number_properties, statistics_basics, data_displays, probability_experiments, plane_transformations, money_best_buys (the topics the owner's weak-Year-7 request meant most first; the owner can reorder).
- **Length:** 3 to 6 sections, about 250 to 450 words, 3 to 5 minutes, 1 or 2 worked examples with 3 or 4 steps, one diagram or more per explain or example section.
- **Reading level for a 12-year-old:** short sentences (about 12 to 15 words, at most 18), everyday words, one idea per paragraph, a key word is explained the first time it appears and shown in `*bold*`, no jargon not on the topic's own list, active voice, examples with numbers, shapes, money, toys and objects only (no people or animals, and no brand names), Australian spelling and units (metres, dollars, cents), and the same naming as the questions' wording (so a term in the lesson is the term in the question).
- **Review:** (1) Claude checks each draft with `validate-lessons` and a maths check: every worked example is re-computed by a script (a small `scripts/check_lesson_maths.py` for `numeric` examples), never trusted from memory; (2) the owner reads and edits each lesson in `/editor`; a lesson is "reviewed" when the owner has saved it once (the commit author is the editor); until then the draft is live but marked `"status": "draft"` and the web shows no label (a draft lesson is shown; it is the owner's call to hold some back with `"hidden": true`, which the checker allows and the app respects). A lesson written by Claude and never opened by the owner is listed in `docs/queue/LEARN-lessons.md` as unreviewed. Open question 2.
- **After Year 7:** the same recipe for Year 7 English next (topics already in `topics.yaml`), then Years 6 and 8 maths, then other years. Each batch is a queue item; the checker, kit and screen do not change except new kinds as needed.

## 10. Deploy path
- A lesson commit to `game-content` `main` (by Claude or by `/editor`) goes live like a question edit: the `game-content` workflow in the editor spec (push touching `packs/**`) moves the `game-content` pin in `game-studio`, which starts `deploy-games-web`; `merge_game_content.py` copies each lesson file into every build (`content/packs/<file>`) and the build's `index.json` pack entry gets `lesson: {path, sha256, size}`. The app reads the lesson through the same content repository as the pack (so offline works like questions).
- Changes to code (kit, screen, checker) go through `game-factory` `main`, the `game-factory` pin, the `ref` in each container, then the deploy, as every game change.
- `plan-games-web.sh` already tracks `game-content`; Change 1 in the editor spec (`CONTENT_TIP` from the last content commit) must include `packs/*.lesson.json` in its path list (it does: `packs`).
- Live check after the push (CLAUDE.md): `https://activemindcraft.com/<build>/build-info.json` shows the new commits; open `/learn/#/lesson/maths/7/fractions_ratios` in Playwright.
- Rollback: revert the commit (editor Undo) or set `"hidden": true`.

## 11. Tests
Flutter (game_core and the template):
- `lesson_validator_test`: every rule in section 3 just inside and just outside; banned app names and living-being words; the 13 real lessons pass.
- Model round trip (parse, write, equal) and unknown-field rejection.
- Widget tests: lesson screen at three sizes (390x844, 844x390, 1280x720) shows no overflow; Next and Back move; the last card's button starts the quiz with the topic; Skip opens the quiz and saves `lessonSkipped`; second visit opens the quiz; "Lesson" button reopens and Back returns to the same question; reduced-motion; text scale 1.5 does not overflow; test IDs present.
- Golden tests: one image per diagram kind at 390 and 844 px (light and dark).
- Painter tests: invalid data (parts 0, shaded over parts) draws nothing without throwing.
- Merge script test (Python): `*.lesson.json` is not read as a pack; the lesson lands in each build and in `index.json`.
- Editor (Go and JS): lesson save changes only its allowed file; the JS preview and the Dart sample for each kind produce the same labelled values (a data-level check, not pixel equal).
Playwright (real browser, per CLAUDE.md), on a local build then on the live site:
- 390x844, 844x390, 1280x720: open `/learn/`, pick Year 7 Fractions and ratios, read every card, check the diagram is drawn (screenshot looked at), `scrollHeight <= innerHeight` on the page body, no horizontal scroll, the Skip button is visible without scrolling.
- First visit opens the lesson; reload after finishing opens the quiz; "Lesson" button reopens it; the quiz after the lesson starts and answers one question.
- Page text contains none of Craft, Scout, Ranger, Champion, Mind, Ember, Presto.
- Dark theme screenshot of one lesson; keyboard only (Tab, Enter, arrows) reads the whole lesson.

## 12. Step order
1. **Format and checker** (game-factory `game_core`): `lesson.dart`, `lesson_validator.dart`, `validate-lessons`, glob skip rules in the merge scripts, `format_limits` additions, tests. One sample lesson in test fixtures (not shipped).
2. **Diagram kit wave 1** (number_line, fraction_bar, grid_array, shape_dims, angle, bar_chart, ratio_blocks) with goldens and `LessonDiagram`.
3. **Lesson screen and flow** (template): cards, step reveal, topic page, Skip, "Lesson" button, saved state, routes, test IDs, widget tests, three layouts. Behind data: a topic with no lesson file behaves as before.
4. **First lesson end to end:** draft `fractions_ratios`, merge into the web builds, deploy, Playwright at three sizes on the live site. Owner reads it and confirms the look before drafting the other 12.
5. **Draft the other 12 Year 7 lessons** (one commit and one deploy each), kit waves 2 and 3 as topics need them (coord_plane, dot_plot, pie_chart, balance, tile_pattern, factor_tree, coins_notes, price_compare, spinner_dice, probability_bar, clock_face, rate_table, fraction_circle).
6. **Editor:** Lesson tab, JS preview, `PUT /packs/:id/lesson` (after the editor's own slice 1 and 2 exist; until then the owner edits through Claude).
7. **Widen:** Year 7 English, then other years; keep the "unreviewed" list.
Each step is pushed and checked live before the next (queue loop rule).

## 13. Risks
- **Editor not built yet.** Today the owner can only edit lessons by asking Claude. Steps 1 to 5 do not depend on it.
- **Glob collision:** a `*.lesson.json` read as a pack breaks the build. Mitigation: the skip filter plus a test, before any lesson file is added.
- **Dart and JS painters drift** in the editor preview. Mitigation: label it "preview", samples shared, data-level test; the learner always sees the Dart painter.
- **Wrong maths in a lesson goes live** (a well-formed but wrong example). Mitigation: scripted re-computation for numeric examples, owner review, 10-edit undo, `hidden` flag.
- **A lesson nobody opens:** forced first-visit lessons can annoy; Skip is always visible and remembered.
- **Reading level is a guess:** the checker's reading warning is rough; the owner's read is the real test, and one child's feedback after step 4 should adjust length.
- **Size:** 13 lessons at about 3 KB is small; diagrams are code, so no image weight. Build size does not change noticeably.
- **App changes later:** the lesson flow lives in the shared template, so apps get it when unpaused; until then web only (the template change must not break an app build: it is behind "a lesson file exists").
- **Painter bugs on odd data** (shaded over parts, huge numbers): validated by the checker, and the painter draws nothing rather than throw.
- **Prompt-text edits** in questions are unaffected by lessons (lessons have no `.ids`).

## 14. Open questions (real ones only)
1. **Hold-back until reviewed:** should a Claude draft go live straight away (recommended: yes, as the studio rule is "saves go live" and the owner edits after), or stay `hidden` until the owner has read it?
2. **First-visit behaviour:** open the lesson first with a visible Skip (recommended), or open the quiz first with a "Read the lesson" button? Changes only step 3.
3. **English sentences with living beings:** the no-people-or-animals rule is clear for maths diagrams; for Year 7 English lessons (later), may an example sentence mention a person or animal in text? (Not needed until Year 7 English starts.)
