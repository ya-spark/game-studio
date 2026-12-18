# Content hierarchy: Subject, Year, Strand, Outcome, Activity (owner, 19 Dec 2026)

Agreed levels, top to bottom:

| Level | Example (Year 7 maths) |
|---|---|
| Subject | Maths |
| Year | 7 |
| Strand | Number (standard names: Number, Algebra, Measurement, Space, Statistics, Probability) |
| Outcome | Rational numbers (a group of activities around one idea) |
| Activity | Adding fractions (today's "topic", the lowest level) |

Rules (owner):
- Today's topics become Activities. Pack ids (e.g. `maths_7_number_properties`), activity ids and live links do not change.
- The player UI sees only Activity. The word "topic" is not shown to players, and Strand and Outcome are never shown. They are data for organising and for the content editor (developer only).
- An activity (one game played on one activity) needs at least 20 qualifying questions (see `docs/FORMAT-CONSTRAINTS.md` section 8).
- Earlier names "Sub strand" and "Concept" were dropped.

## Hierarchy file with ids (owner, 19 Dec 2026; built 3:24 am AEDT)

One data file, `game-content/hierarchy.yaml` (private, organising data only: no build, deploy or app reads it; `scripts/no_strand_leak_check.py` confirms it by key and id). It lists every Subject, Year, Strand, Outcome and Activity for Year 7 and Year 8, maths and English: 9 strands, 32 outcomes, 84 activities (Year 7 maths 69, Year 7 English 5, Year 8 maths 5, Year 8 English 5; 28 built, 5 staged, 51 not built). Older years are not in it yet; the check compares only the years it covers with `topics.yaml`.

Final rules (owner, 19 Dec 2026):
- **All ids and keys are opaque numbered ids; names are display only.** Strand `str_001`, outcome `out_0001`, activity `act_0001`; the `next` counters in the file give the next free number. Ids are never reused, never renumbered and never edited, and the number says nothing about position, parent, subject or year. Display names (`name`) change freely and nothing else changes with them, so saved progress is never orphaned.
- **Front-end key**: for every new activity the key in `topics.yaml` and the catalog is its activity id (`act_0001`). The old live activities keep their readable key as `legacy_key` with `legacy: true` (live links and keys never change); their `act_` id is their permanent identity in the hierarchy file.
- **Pack folders are `<subject>_<year>_<activity id>`**, for example `maths_7_act_0001` (no "pack" word; the folder is under `packs/` or `staging/`). A pack maps to exactly one activity, never to an outcome. The folder name is a file name and label, not the identity; it never changes when a display name changes. Old live packs keep readable names (`maths_7_number_properties`). Confirm with the owner that this stays readable only for old packs (it does for now).
- **Order lives in one place**: the `order` section (strand order per subject; per year the outcomes in order, each with its activities in order). Nothing derives order from ids or from where an entry sits in the file. An activity belongs to the one outcome it is listed under; an outcome has one `strand` and sits in one subject and year; item ids stay per-pack counters.
- **Strand and Outcome never ship** (owner): they exist only on the authoring side (the hierarchy file, the tables in `game-content/docs/hierarchy/`, the content editor, which may show them). The build, built pack json, `catalog.json`, `topics.yaml`, `skills.yaml`, the apps and the browser carry only Subject, Year and Activity.
- Where an outcome would mix two strands it was split: "Angles and lines" (Measurement) and "Drawing shapes" (Space); "Integers" (Number) and "The number plane" (Space). No activity changed strand.
- The five staged Outcome 1 packs are `maths_7_act_0001` to `maths_7_act_0005` (place value, adding and subtracting, multiplying and dividing, rounding and estimating, order of operations); their `topic` is the act id. Switching them on: `python3 game-content/scripts/gen/activate_y7.py act_0001 ...`.

Checks and tools (game-content): `python3 scripts/hierarchy_check.py` (repeated keys, id formats, counters above the highest id, activity with no or several outcomes, outcome with no strand or not listed once, strand not in the order, pack named but not in `packs/` or `staging/`, pack not `<subject>_<year>_<activity id>`, front-end key used twice, `topics.yaml` activity with no entry); `python3 scripts/no_strand_leak_check.py` (no strand or outcome key or id in anything shipped; no build script mentions the hierarchy files); `python3 -m unittest scripts/test_hierarchy.py`; `python3 scripts/hierarchy_tables.py` regenerates the tables in `year-7.md` and `year-8.md` (same column headers the editor reads; Gaps and notes untouched). The Activity id column shows `act_0001` (and the old key for a legacy activity), the Activity column the display name, the Pack column the pack folder.

### How to insert an activity or outcome (nothing else is renumbered)
1. Open `game-content/hierarchy.yaml`; read `next` (for example `activity: 85`).
2. New activity: add `act_0085:` under `activities:` with `name`, `pack: null`, `status: "not built"`, `items`, `codes`, optional `note`; bump `next.activity` to 86.
3. New outcome: add `out_0033:` under `outcomes:` with `name` and `strand` (an existing strand id); bump `next.outcome`. Add `- outcome: out_0033` with `activities: [...]` to that year's list in `order`, where you want it. New strand: `str_010`, bump `next.strand`, add its id to `order.<subject>.strands`.
4. Put the activity id in the `activities:` list of its outcome, where you want it: that list is the only order.
5. Run `python3 scripts/hierarchy_check.py` and `python3 scripts/hierarchy_tables.py`, then commit.
6. When the pack is built: folder `<subject>_<year>_act_0085`, `topic` = `act_0085`, set `pack` and `status`; to go live add `act_0085: <name>` to `topics.yaml` and regenerate `skills.yaml` (`docs/ADD_A_PACK.md`).
Renaming a display name: edit `name` and run `hierarchy_tables.py`; nothing else changes.

Not started for the code side (owner: no agents until told); the hierarchy file above is done. When started: `topics.yaml` gets the nested shape with backward-compatible loaders, Year 7 maths first; the player "topic" wording in `games-web/overlay` (Dart, needs Flutter) changes to "Activity"; strand and outcome never appear in player text.

## Year 7 maths activity order (19 Dec 2026, private)
The order lives in one place: the key order of `maths: 7:` in `game-content/topics.yaml` (site, player and `make_catalog.py` read it as the teaching order; `skills.yaml` is regenerated from it with `scripts/gen_skills.py`). `games-web/scripts/merge_game_content.py` now lets that order win over the older order in the app's own `topics.yaml` (app-only topics follow); before, the app's five topics came first and the rest were appended. Dart (`Topics.orderFor`) already follows file order, so no Dart change was needed.

Source: the contents supplied by the owner are the 2013 edition (ISBN 9781107626973, 11 chapters), not the 2024 edition found earlier, which may differ. Order, by first appearance of each activity's content:

| Order | Activity | Book chapters |
|---|---|---|
| 1 | Whole numbers and factors | 1 Computation with positive integers; 11 Introducing indices (divisibility, primes, indices, roots) |
| 2 | Angles and triangles | 2 Angle relationships |
| 3 | Working with integers | 3 Computation with positive and negative integers |
| 4 | The Cartesian plane and transformations | 3F The Cartesian plane (also 8) |
| 5 | Fractions and ratios | 4 Understanding fractions, decimals and percentages; 6 |
| 6 | Decimals and percentages | 4; 6 Computation with decimals and fractions |
| 7 | Probability and experiments | 5 Probability |
| 8 | Area, perimeter and time | 7 Time; 10 Length, perimeter and area |
| 9 | Algebraic expressions and equations | 8 Algebraic techniques 1; 9 Equations 1 |
| 10 to 13 | Ratios and rates; Money and best buys; Data displays and spread; Mean, median, mode and range | not in this book (no ratio, money or statistics chapter), kept last |

Choice: the number plane sits at chapter 3F, so it follows negative numbers; algebra comes after measurement because its first chapter is 8. Nothing public names the book or the curriculum. Any change is one edit of that key order.

### Names (19 Dec 2026)
Display names follow the national Year 7 topic wording in plain words; ids, pack ids and links unchanged. Defined only in `game-content/topics.yaml` (and the hierarchy table). Old to new: Number building blocks to Whole numbers and factors; Working with negative numbers to Working with integers; The number plane and moving shapes to The Cartesian plane and transformations; Chance and experiments to Probability and experiments; Letters for numbers to Algebraic expressions and equations; Ratio and rates to Ratios and rates; Reading and choosing graphs to Data displays and spread; Averages and statistics to Mean, median, mode and range. Unchanged: Angles and triangles, Fractions and ratios, Decimals and percentages, Area perimeter and time, Money and best buys. Pack titles and lesson titles still carry the old names for Number building blocks, Letters for numbers and Averages and statistics (pack and lesson JSON/CSV `title`, and `scripts/gen/gen_y7_maths.py`); left as is, not shown as the activity name.

Update 19 Dec 2:07 am AEDT: the Year 7 activity list in game-content/docs/hierarchy/year-7.md was rewritten as our own list (15 Outcomes, 69 Activities; 13 map to existing packs, 56 are marked new, no pack yet). Nothing built or changed; owner has not said start.
