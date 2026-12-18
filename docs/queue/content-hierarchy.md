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
