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
The order lives in one place: the key order of `maths: 7:` in `game-content/topics.yaml` (the site, the player and `make_catalog.py` read it as the teaching order; `skills.yaml` is regenerated from it). `games-web/scripts/merge_game_content.py` now lets that order win over the older order in the app's own `topics.yaml` (app-only topics follow); before, the app's five topics came first and the rest were appended.

Order: Number building blocks, Fractions and ratios, Decimals and percentages, Letters for numbers, The number plane and moving shapes (after algebra: the book's tables, rules and Cartesian plane sit with the algebra chapters), Working with negative numbers, Angles and triangles, Averages and statistics, Reading and choosing graphs, Chance and experiments, Area, perimeter and time, Ratio and rates, Money and best buys (these two are not named book chapters, so last).

Caveat: the book's chapter order is unconfirmed. Only a partial chapter list from search summaries was found (see `cambridge-y7-nsw-compare.md`). Re-check when the publisher contents PDF can be read. Nothing public names the book or the curriculum. Any change is one edit of that key order. Dart (`Topics.orderFor`) already follows file order, so no Dart change was needed.
