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

Not started (owner: no agents until told). When started: `topics.yaml` gets the nested shape with backward-compatible loaders, Year 7 maths first; the player "topic" wording in `games-web/overlay` (Dart, needs Flutter) changes to "Activity"; strand and outcome never appear in player text.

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
