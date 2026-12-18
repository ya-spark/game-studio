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
| 1 | Number building blocks | 1 Computation with positive integers; 11 Introducing indices (divisibility, primes, indices, roots) |
| 2 | Angles and triangles | 2 Angle relationships |
| 3 | Working with negative numbers | 3 Computation with positive and negative integers |
| 4 | The number plane and moving shapes | 3F The Cartesian plane (also 8) |
| 5 | Fractions and ratios | 4 Understanding fractions, decimals and percentages; 6 |
| 6 | Decimals and percentages | 4; 6 Computation with decimals and fractions |
| 7 | Chance and experiments | 5 Probability |
| 8 | Area, perimeter and time | 7 Time; 10 Length, perimeter and area |
| 9 | Letters for numbers | 8 Algebraic techniques 1; 9 Equations 1 |
| 10 to 13 | Ratio and rates; Money and best buys; Reading and choosing graphs; Averages and statistics | not in this book (no ratio, money or statistics chapter), kept last |

Choice: the number plane sits at chapter 3F, so it follows negative numbers; algebra comes after measurement because its first chapter is 8. Nothing public names the book or the curriculum. Any change is one edit of that key order.
