# Question format constraints

Every question item has limits, and every game declares what it can show. A game is offered only the items that fit it. Limits live in one place in code (`game-factory/game_core/lib/engine/content/format_limits.dart`); the validator, the pool report, the editor and the game tests all read them. Measurements and earlier wording are in `docs/format-constraints-archive.md`.

Formats and fields: `docs/CONTENT_FORMAT.md`.

## 1. Item limits (every item must meet these)

| Format | Limits |
|---|---|
| All | question text 1 to 300 characters; explanation 1 to 250; plain text only (emoji allowed as simple pictures, never people); no leading or trailing spaces; difficulty 1 to 5; at most one image, with alt text of 1 to 120 characters |
| Multiple choice (`mcq`) | 2 to 4 options, all different, each 1 to 150 characters; exactly one correct; true or false is the 2-option case |
| Series (`series`) | 3 to 8 steps, all different, each 1 to 80 characters; one correct order |
| Pairs (`pairs`) | 3 to 6 pairs; every left side different and every right side different; each side 1 to 60 characters |
| Category (`category`) | 2 to 4 categories (names 1 to 30 characters); 3 to 12 items (each 1 to 80), each in one category |
| Match the following (`match`) | 3 to 6 left items and 3 to 8 right items; every left item has exactly one correct right item; the right side may have extra wrong items, and several left items may share one right item; each side 1 to 60 characters; the two sides are different kinds of thing (for example term and meaning) |
| Word (`word`) | one word of letters only, 3 to 14 letters; hint 1 to 100 characters |
| Number (`numeric`) | integer or decimal, at most 8 digits and 3 decimal places; unit at most 20 characters; typeable on a number pad |
| Fill the gaps (`cloze`) | 1 to 3 gaps; each gap has 1 to 6 accepted forms, each 1 to 20 characters; whole text at most 200 characters |

## 2. The profile of an item

The tool works out a profile for every item. Authors never set it and it is never stored in a pack.

| Measure | What it is |
|---|---|
| Kind | single (one question, one answer), multi-part (series, pairs, match, category, fill the gaps), group (several questions on one shared graph or passage; a format still to be added) |
| Type | the item's format |
| Parts | count of options, steps, pairs, items or gaps |
| Answer size | A1 to A4 (section 3) |
| Question size | Q1 to Q3 (section 4) |
| Image | I0 to I3 (section 5), plus shape: wide, square or tall |
| Wrapping | the longest unbreakable run, and which fields may wrap (section 6) |

Length is counted in characters (a symbol counts once). Real text width is a later refinement.

## 3. Answer size: A1 to A4

Answer size is the length of the longest answer-side text in the item: a multiple-choice option, a series step, a pairs side, a category item.

| | A1 Tiny | A2 Small | A3 Short | A4 Long |
|---|---|---|---|---|
| Longest answer text | 5 or fewer characters | 6 to 12 | 13 to 30 | more than 30, up to the item limit |
| Tile limit (series, pairs, category) | 5 | 12 | 24 | up to the item limit |
| Looks like | 12, 0.5, 3/4, -7, 25% | 2 x 3^2, 1:4, 15 min | a short phrase | a sentence |
| Fits | doors, balloons, small tiles | cards, small tiles | wide cards, domino tiles | full-width cards that wrap |
| Suits (starting values) | Door runner, Balloon pop | Memory match | Judge bot, Tug of war, Shooter, Domino chain, Sort into bins | Flash review, Quick quiz, Fill the gap |
| Year 7 maths multiple choice (143 items) | 51% | 25% | 18% | 4% |
| Year 7 maths pairs (73) | 28% | 42% | 27% | 1% |
| Year 7 maths category (77) | 36% | 24% | 29% | 9% |
| Year 7 maths series (74) | 31% | 18% | 35% | 14% |

A game that accepts A2 accepts A1 as well, and so on up. Number items are typed, so their rule is still to be set.

### Series played in Door runner
A series can also be played as a run of doors. The question shows the series so far. Each door carries one possible next step; the right door adds that step to the question, the series rolls over to show it, and the next round asks for the following step, until the series is complete. Rules:
- A round is one step after the first. A series of 3 to 8 steps gives 2 to 7 rounds (the first step is shown to start).
- Wrong doors are other steps of the same series that are not next, and, if there are too few, steps from other series items of the same topic.
- Door runner's answer limit applies to each step (A1, at most 5 characters), so number sequences fit and sentence steps do not.
- A wrong door follows the level's wrong-door rule and the step stays unplaced.

## 4. Question size: Q1 to Q3

| | Q1 | Q2 | Q3 |
|---|---|---|---|
| Question text | up to 40 characters | 41 to 150 | 151 to 300 |

## 5. Image size: I0 to I3

An item has at most one image. The tool reads the size from the file.

| | I0 None | I1 Small | I2 Medium | I3 Large |
|---|---|---|---|---|
| Meaning | no image | an icon beside the text, about 160 px or less | a picture or diagram with its own area | a diagram or graph the question depends on |
| Question text shown with it | up to the game's limit | up to Q2 | Q1 for action games, Q2 for card games | Q1, and the game needs a full-width question area |

Pixel thresholds are set when the tool reads real files.

## 6. Wrapping

- An unbreakable run is a run of characters with no space (`12345`, `-7.25`, `3/4`, `25%`). It is never split over two lines.
- A maths expression stays on one line when its parts are joined by no-break spaces (U+00A0). A plain space may break.
- A field with no plain space never wraps. A field with a plain space may wrap.
- A game declares how wide an unbreakable run it can show, and whether it wraps text at all.
- An item fails a game if any never-wrap field is wider than the game's width, even if the total text is short. For example, a 6-digit number is A2 but fails a game whose doors show 5 characters.

## 7. How a game qualifies items

Each game declares:
- the types and kinds it plays
- its number of parts (for example Door runner: 2 to 4 options)
- its largest answer size, question size and image
- its unbreakable width, and whether it wraps text
- any extra rule (for example Bridge builder: a whole-number answer from 0 to 999)

An item qualifies when every measure of its profile fits the declaration. The game appears for a topic only when at least `minPool` (default 4) items qualify. Items a game rejects still play in other games and in Study.

Starting declarations (to be set from each game's real layout):

| Game | Types | Largest answer | Largest question | Image |
|---|---|---|---|---|
| Door runner | multiple choice, series | A1 | Q2 | I0 |
| Balloon pop | multiple choice, number | A1 | Q2 | I1 |
| Bridge builder | number (whole number 0 to 999) | not applicable | Q2 | I0 |
| Memory match | pairs (and match items with one right item per left and no extra rights) | A2 | Q1 | I1 |
| Judge bot, Tug of war | multiple choice | A3 | Q2 | I2 |
| Shooter | multiple choice, category | A3 | Q2 | I1 |
| Domino chain | series | A3 | Q2 | I1 |
| Sort into bins | category | A3 | Q2 | I1 |
| Flash review, Quick quiz, Fill the gap | all, including match | A4 | Q3 | I3 |
| Match the following (game to be built) | match | A3 | Q2 | I1 |

## 8. How it is enforced

1. The limits are constants in one file; changing a limit is a visible change in one place.
2. The validator reports an item that breaks a section 1 limit as an error, naming the item, field and limit.
3. Each game declares its limits with the game; the matcher, `minPool` and the pool report count only items that qualify.
4. Each game has a test that builds items at the smallest and largest values it declares and plays a round.
5. The pool report shows, per topic and per game, how many items qualify, by profile. The editor shows each item's profile.
6. Widening a limit is safe. Narrowing one needs the content fixed first.

## 9. To be settled

- The exact numbers per game, from each game's layout
- Pixel thresholds for image sizes
- The rule for number items
- Which game plays `match` items best (a two-column lines game is needed for extra rights and shared rights)
- Whether the editor inserts no-break spaces in maths expressions
- Whether images can be answer options
- Whether groups become a format
- Whether a game may shrink text instead of rejecting an item
