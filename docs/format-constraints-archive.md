# Format constraints: earlier text, kept verbatim (archive)

The current standard is `docs/FORMAT-CONSTRAINTS.md`. This file is the full earlier text with its measurements, for reference only.

# Question format constraints (proposal, owner direction 2026-11-21)

Why: a game can only support a format if it can rely on the shape of the items. Today the rules are loose (the validator mostly sets minimums: `mcq` at least 2 options, `pairs` at least 2, and so on) and each game quietly protects itself (`balloon_pop_rules`, `tug_of_war_rules` and `word_grid_rules` return null for items they cannot play). So a game can appear with a pool it cannot actually play. This file sets the limits in one place. The numbers are **proposals**: they are checked against the existing content (section 4) but not yet against each game's layout.

The format list and fields are in `docs/CONTENT_FORMAT.md` (in each app and the template). Formats and the game matrix are in `docs/VISION-education.md`.

## 1. Two tiers

1. **Format envelope** (section 2). Limits that apply to every item of a format. The validator enforces them as **errors**, so every game may rely on them without checking. Both universal games (Quick quiz and Flash review) must handle any item inside the envelope.
2. **Game limits** (section 3). A game may be stricter than the envelope, for layout or rules reasons. It declares them with the game, and the matcher offers it only items that fit. Items outside a game's limits still play in other games and in Study.

Rule of thumb: put a limit in the envelope only if every game can live with it; otherwise it is a game limit.

## 1a. Principle: the two sides must meet (owner, 2026-11-21)
Item limits and game limits are designed together so that **most items play in most games**. A game limit stricter than the envelope is the exception and needs a reason (a layout that cannot adapt). Before narrowing, a game first tries to adapt: wrap or shrink text, scroll, reduce decoys. Authors write to the shared **short band** (below) by default, so what they write plays almost everywhere.

**Size class.** Each item gets a derived class, computed by the tool (authors never set it):
- `short`: prompt at most 150 characters, `mcq` options at most 30, tiles (series steps, pair sides, category items) at most 24. Numbers, single words, short phrases.
- `long`: inside the envelope but beyond `short`: sentences, story steps, reading answers.

Action games (shooter, balloon pop, door runner, memory match) accept `short` only. Card-style games (tug of war, domino chain, sort into bins, cloze fix, quick quiz, flash review, true or false) accept both. So a sentence-heavy English topic feeds the card games and a number or vocabulary topic feeds all of them.

**Measures** (shown by `content_cli pool`): per game, the share of items of its formats it accepts; per topic, how many games can play it. A game that rejects more than a quarter of the items of its formats must either adapt or say why.

## 2. The envelope (validator errors)

| Format | Constraint |
|---|---|
| All | `prompt` 1 to 300 characters (over 150 makes the item `long`); `explanation` 1 to 250; plain text only (no markup; emoji allowed as simple pictures, never people); no leading or trailing spaces; `difficulty` 1 to 5; at most one image, with `image_alt` of 1 to 120; text that is read aloud must be speakable (symbols such as ×, ÷ and = are allowed) |
| `mcq` | 2 to 4 options, all different, each 1 to 150 characters; **exactly one correct** (a multiple-answer question is not an `mcq`); true or false is the 2-option case |
| `series` | 3 to 8 steps, all different, each 1 to 80 characters; one unambiguous correct order |
| `pairs` | 3 to 6 pairs; every left different **and every right different**; each side 1 to 60 characters |
| `category` | 2 to 4 categories (each name 1 to 30 characters); 3 to 12 items (each 1 to 80), every item in exactly one category, every category has at least one item |
| `word` | `answer` is one word of letters only, 3 to 14 letters; `hint` 1 to 100; `letters` (if given) at most 20 and contains every letter of the answer |
| `numeric` | answer is an integer or decimal of at most 8 digits and 3 decimal places; `unit` at most 20 characters; an optional `expression` must equal the answer; typeable on a number pad (digits, `.`, `-`); `tolerance` 0 or more |
| `cloze` | 1 to 3 gaps; each gap has 1 to 6 accepted forms, each 1 to 20 characters; whole text at most 200 characters; every gap in the text has an entry and no entry is unused |

## 3. Game limits (proposed; confirm from each game's layout and code when its manifest is written)
Games take the envelope as far as they can. What they add beyond it is below. `short` and `any` are the size classes above.

| Game | Formats and limits beyond the envelope |
|---|---|
| Shooter (built) | `mcq` (single answer, 2 to 4 targets) and `category` (which group is this entry in), `short` only |
| Door runner | `mcq`, `short` only (doors carry the option text) |
| Balloon pop | `mcq` and `numeric`, `short` only (wrong balloons are made by the game) |
| Memory match | `pairs`, `short` only (card faces) |
| Tug of war, True or false, Cloze and grammar fix | `any` size class (cards); True or false: exactly 2 options |
| Domino chain (was Series builder) | `series`, `any`, `minPool` 1 (was 3): short steps (all up to 24 characters) are tall dominoes, long ones wide dominoes; a session is up to 6 chains |
| Sort into bins | `category`, `any` |
| Word builder | `word` and `cloze`, `any` |
| Word search and crossword | `word` of 3 to 10 letters only (as in `word_grid_rules.dart` today); several words per round |
| Bridge builder (id `bridge_builder`) | `numeric` whose answer is a **whole number from 0 to 999** (644 of 778 numeric items today; the game builds its own solution from the target and does not use `expression`) |
| Flash review, Quick quiz | everything inside the envelope, `any` (Quick quiz today plays `mcq` only; see the gaps in the vision document) |

Limits can be a size (options, steps, pairs), a length (characters), a size class, or a required value range (a whole-number answer).

## 4. Existing content against the envelope (content repo, 2026-11-21)

| Format | Items | Observed | Outside the proposed envelope |
|---|---|---|---|
| `mcq` | 1,613 | 4 options in 1,500, 2 in 97, 3 in 16; none multi-correct; 348 have an option over 30 characters; 212 prompts over 100 | none (longest prompt is 262) |
| `series` | 185 | 3 to 7 steps; 97 have a step over 12 characters | none |
| `pairs` | 168 | 3 or 4 pairs | 1 item with a repeated right side |
| `category` | 149 | 2 or 3 categories; 3 to 6 items | 1 item with only 3 items; categories with a single item not yet counted |
| `word` | 97 | 3 to 14 letters, all letters only | 1 item of 14 letters |
| `numeric` | 778 | up to 6 digits, up to 3 decimals | none |
| `cloze` | 50 | 1 or 2 gaps | none |

So the envelope would reject only a handful of items (to fix, not to grandfather). Not yet measured: image counts, speakability, per-category counts, and the game limits in section 3 (for example how many `mcq` options are over 20 characters for the shooter).


### Fit to the `short` band (same data, 2026-11-21)
Share of items in the `short` class (prompt at most 150, options at most 30, tiles at most 24): `mcq` 77%, `series` 66%, `pairs` 68%, `category` 56%, `word` 99% (3 to 12 letters), `cloze` 100%, `numeric` 98% (only long prompts are over the band). A tighter band (options 20, tiles 8 to 14) would have cut `series` to 36% and `pairs` to 42%, so those numbers are too strict. The long items are mostly sentences in English topics (story steps, reading answers), which is why the two size classes exist. Action games therefore see roughly two thirds of the items of their formats, and the card games see all.

Authoring guidance that follows: write `short` items by default, and use `long` only where the topic is sentence-based.

## 5. How it is enforced

1. **One constants file** in the shared engine (`lib/engine/content/format_limits.dart`) holds the envelope. The validator, the CSV tool messages, the pool report and the game tests all read it. Changing a limit is a visible, reviewed change in one place.
2. **Validator:** envelope violations are errors, with a message that names the item, the field and the limit.
3. **Game limits in the manifest:** each `MiniGame` declares what it accepts (formats, size class, required fields; a predicate for the rare special case). The matcher, `minPool` and the pool report count only accepted items, so a game never appears with a pool it cannot play. The silent `return null` paths in the rules files become a safety net, not the filter.
4. **Contract test per game:** build items at the **minimum and maximum** of the game's accepted limits for each supported format (generated from the constants), and the game must build and finish a round. A game that cannot handle a limit it declares fails CI.
5. **Authoring feedback:** `content_cli pool` reports, per topic and skill, how many items each game accepts, so an author can see which games a topic can feed.
6. **Changes:** widening a limit is safe. Narrowing one needs a content fix first. A new format or a changed field shape is an engine version bump that the three Craft apps and the Mind hubs take together through `sync_engine.py`.

## 6a. Decided (owner delegated, recommendation adopted, 2026-11-21)
- **No `expression` rule (corrected 2026-11-21).** The first version required every maths `numeric` item to carry an `expression`, on the belief that Bridge builder needs it. The code shows no game reads `expression` (it is only a validator cross-check) and Bridge builder needs a whole-number answer from 0 to 999. 265 items lack an `expression` and almost none have a natural one, so the rule was dropped (owner, 2026-11-21): `expression` stays optional and is checked when present; Bridge builder's limit is the whole-number answer.
- **One set of `short` thresholds for all apps** (prompt 150, options 30, tiles 24). Measured by school stage: Scout content (Years 0 to 6) is 89% `short`, Ranger (7 to 10) 72%, Champion (11 to 12) 64%, so Scout does not need a tighter band; the pool report shows each app's rate, and the thresholds can be revisited if a game rejects too much.
- **Envelope `mcq` stays at 2 to 4 options and exactly one correct answer.** A fifth option or a multiple-answer question would be a deliberate engine change (a new format for multiple answers).

## 6. Open points
- Confirm the section 3 numbers from the real layouts (phone and tablet, large text sizes) when each manifest is written.

## 7. Corrections after running the validator over all content (2026-11-21)
The first envelope was written from a sample and rejected 555 of 3,040 items. The real maxima are options 145 characters, series steps 73, pair sides 49, category items 74, units 17, words 14 letters, and some cloze gaps have 5 accepted forms. The envelope was widened to fit (options 150, steps 80, pair sides 60, category items 80, category names 30, units 20, words 14 letters, cloze forms 6, categories from 3 items), a category may have a single item (nine items do), and emoji are allowed (Foundation to Year 2 counting items use fruit, fish and coloured circles as pictures). The `short` thresholds (prompt 150, options 30, tiles 24) are unchanged; the envelope must sit above them or no item could be `long`. After this the validator found one real content error (a month-days pair set whose rights repeat), fixed in the content repo. The tile and option limits are therefore generous on purpose: Quick quiz and Flash review must wrap long text.

## 8. Question buckets (STANDARD, confirmed by the owner 18 Dec 2026; draft written 2:40 am AEDT; owner: "set the question buckets as standard so games can qualify them")

Replaces the two size classes (short/long) with four buckets, so a game can say how much text it can show and the matcher offers it only items that fit. Derived from the item by the tool, never authored, never stored in packs (same as the size class today). Not yet in code: `format_limits.dart` still has `short`/`long`; changing it needs Flutter (queued).

**Answer bucket** (longest answer-side text: `mcq` option, `series` step, `pairs` side, `category` item; characters counted as code points):

| Bucket | Longest answer-side text | Example (maths) |
|---|---|---|
| A1 Tiny | 5 or fewer | 12, 0.5, 3/4, -7, 25% |
| A2 Small | 6 to 12 | 2 x 3^2, 1:4, 15 min |
| A3 Short | 13 to 30 (tiles of series, pairs, category: up to 24) | short phrases (today's `short`) |
| A4 Long | above A3, inside the envelope | sentences |

**Prompt bucket** (question text): P1 up to 40 characters, P2 41 to 150, P3 151 to 300 (envelope maximum).

**Numeric items** are typed, so the answer is not shown as an option. They get the answer bucket from the answer's characters (sign, digits, point; for example -12.5 is 5) only for games that show the answer. To be decided.

**How a game qualifies items.** The game declares the largest answer bucket and largest prompt bucket it accepts (and its item types, answer count and any extra rule). An item qualifies when its buckets are at or below the game's. `short` today means A3 or smaller and P2 or smaller, so existing games keep their meaning until each is moved to the new declaration. The pool report counts, per topic and per game, items by bucket.

**Proposed starting declarations** (to confirm from each layout, see the per-game plan to come):

| Game | Item types | Max answer bucket | Max prompt bucket |
|---|---|---|---|
| Door runner | mcq | A1 Tiny (owner: not more than 5 characters per option) | P2 (question shown in a chip and a dialog) |
| Balloon pop | mcq, numeric | A1 Tiny | P2 |
| Bridge builder | numeric (whole number 0 to 999) | not applicable | P2 |
| Memory match | pairs | A2 Small | P1 |
| Judge bot, Tug of war, Shooter | mcq (Shooter also category) | A3 Short | P2 |
| Domino chain, Sort into bins | series; category | A3 Short | P2 |
| Flash review, Quick quiz, Fill the gap | all | A4 Long | P3 |

**Year 7 maths, measured 18 Dec** (packs `maths_7_*`, longest answer-side text per item; `numeric` not measured because the answer field was not read):

| Type | Items | Tiny | Small | Short | Long |
|---|---|---|---|---|---|
| mcq | 143 | 74 (51%) | 36 (25%) | 26 (18%) | 7 (4%) |
| pairs | 73 | 21 (28%) | 31 (42%) | 20 (27%) | 1 (1%) |
| category | 77 | 28 (36%) | 19 (24%) | 23 (29%) | 7 (9%) |
| series | 74 | 23 (31%) | 14 (18%) | 26 (35%) | 11 (14%) |

Per topic, mcq items with all options tiny: number_properties 12 of 16, fractions_ratios 11 of 13, probability_experiments 11 of 16, decimals_percentages 9 of 12, ratio_rates 8 of 14, money_best_buys 7 of 13. Thin for a Tiny-only game (minPool 4 still met): integer_operations 0 of 4, statistics_basics 0 of 3, plane_transformations 2 of 14, angles_triangles 1 of 4. So a 5-character limit would leave Door runner and Balloon pop with a thin mcq pool on several topics; Balloon pop also plays numeric, which helps.

Open points (owner): thresholds 5, 12, 30 (and 24 for tiles) and 40, 150, 300 as above; numeric bucket rule; whether Door runner's prompt limit should be tighter than 150.

### 8a. Question space: prompt plus image (owner, 18 Dec 2026)
The prompt and the image share the space a game gives the question, so a game qualifies an item on both together.

Today (checked in code and docs): an item has an optional `image` (a path) and `image_alt` (required with it), at most one image per item. Nothing records the image's size or shape, and no Year 7 maths pack uses an image yet. So the rule below needs the size read from the file.

**Image bucket** (derived by the tool from the image file; authors do not set it; `image_alt` stays required):

| Bucket | Meaning | Example |
|---|---|---|
| I0 None | no image | most items |
| I1 Small | an icon or small picture that sits beside the text; about 160 px or less on the longer side | a shape, a coin, a clock face |
| I2 Medium | a picture or diagram that needs its own area but may share the screen with the text | a number line, a triangle with angles |
| I3 Large | a diagram or graph the question depends on, needs most of the play area | a bar graph, a transformation grid |

Also recorded: shape (wide, square or tall), because a wide graph and a tall figure fit different layouts. The exact pixel thresholds are to be set when the tool reads real files.

**A game declares its question space**: the largest image bucket it can show, and the largest prompt bucket it can show together with each image bucket. Proposed rule of thumb:

| Image | Prompt the game must be able to show with it |
|---|---|
| I0 None | up to the game's prompt bucket (P1, P2 or P3) |
| I1 Small | up to P2 (150 characters) |
| I2 Medium | up to P1 (40 characters) for action games; up to P2 for card games |
| I3 Large | up to P1 (40 characters), and the game needs a full-width question area |

**Starting declarations** (to confirm from each layout):

| Game | Image bucket accepted | Note |
|---|---|---|
| Door runner | I0 (none) for now | the question sits in a small chip; a dialog could show an image later |
| Balloon pop | I0, I1 | little room above the balloons |
| Bridge builder | I0 | |
| Memory match | I0, I1 | card faces |
| Judge bot, Tug of war | up to I2 | a statement card has room for a picture |
| Shooter | I0, I1 | |
| Domino chain, Sort into bins | I0, I1 | tiles carry text; an image can belong to the question only |
| Flash review, Quick quiz, Fill the gap | up to I3 | card layouts can scroll and give the image the full width |

Effect: a graph or diagram question is offered only to games that can show it, so Year 7 data displays and plane transformations (which need pictures) would go mostly to the card games, and the action games take the tiny-answer, no-image items.

Open points (owner): the pixel thresholds for I1 to I3; whether an image counts for the multiple-choice answers too (pictures as options), which this standard does not cover yet; whether a game may shrink or scroll an image instead of rejecting the item.

### 8b. Wrapping (owner, 18 Dec 2026)
Whether text may wrap is part of the profile. A number, an expression or a short label must not be split over two lines; a sentence may.

**Rules (draft)**
- **Unbreakable run:** a run of characters with no space (for example `12345`, `-7.25`, `3/4`, `25%`). It is never split. The tool measures the longest unbreakable run in every answer, tile and prompt.
- **Keep together:** an author keeps a maths expression on one line by writing a no-break space (U+00A0) between its parts, for example `3 + 4` with no-break spaces. The tool treats the whole expression as one unbreakable run. Plain spaces may break. (Content tools should convert spaces inside maths expressions automatically where it is safe; to be decided.)
- **Wrap flag (derived):** each text field is `wrap` (has a plain space, may wrap) or `no-wrap` (single run). A field with no plain space is always `no-wrap`.
- **Longest unbreakable run** becomes a measure in the profile, next to the answer size. A game declares how wide an unbreakable run it can show (for example Door runner: 5 characters in a door, never wrapped) and whether it wraps text at all (a door may not wrap an option; a card may wrap a prompt).
- **Qualify:** an item fails a game if any no-wrap field is wider than the game's unbreakable width, even if the total text is short. Example: a 6-digit number is Small but fails a game whose doors show 5 characters unbroken.
- **Shrink instead of reject:** a game may declare it can shrink text to fit; the pool report counts those items separately.

Open points (owner): the unbreakable width per game (from layouts); whether numbers over a certain length get thousands spacing; whether the editor auto-inserts no-break spaces in expressions.

### 8c. Status (owner: "lets confirm the draft standard", 18 Dec 2026)
Sections 8, 8a and 8b are the standard: the profile of derived measures (kind, type, parts, answer size, question size, image, answer form, wrapping) and the rule that a game declares limits and qualifies only items that fit on every measure. Character count is the first version; real text width is a later upgrade.

Still open, to settle from each game's real layout (next step, nothing built yet): the exact numbers per game (the starting values in the tables are guesses); pixel thresholds for image sizes; the numeric bucket rule; whether the editor inserts no-break spaces in expressions; whether images can be answer options; whether groups (several questions on one graph or passage) become a format; and whether games may shrink text instead of rejecting items. Code change (`format_limits.dart`, game declarations, pool report, editor display) needs Flutter and starts only when the owner says.
