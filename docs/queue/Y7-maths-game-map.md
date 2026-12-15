# Y7 maths: which game suits which question (15 Dec 2026)

Item types a game can play are fixed in code (`itemTypes`); this table adds what each game suits, so each topic's playlist puts the right game first. Build the playlist from this table (web: the "games that can run this topic" list; first game = first row that fits).

| Game | Plays | Best for Year 7 maths | Use on topics |
|---|---|---|---|
| Balloon pop | mcq, numeric | quick calculation, estimate, "which is bigger" | decimals_percentages, number_properties (squares, roots), integer_operations |
| Bridge builder | numeric | build a sum to hit a target; mental arithmetic, order of operations | number_properties, integer_operations, decimals_percentages |
| Door runner | mcq | fast choice between 3 or 4 answers; common mistakes | all topics, mixed rounds |
| Judge bot | mcq true/false | spotting wrong statements and misconceptions ("0.5 is smaller than 0.25") | decimals_percentages, ratio_rates, number_properties (needs G-26 statements for more) |
| Flash review | all | recall of facts: squares, factors, fraction/decimal/percent | revision of any topic |
| Domino chain | series | ordering: sequences, order of operations steps, smallest to largest | number_properties, decimals_percentages (ordering), ratio_rates (steps) |
| Memory match | pairs | equivalents: fraction = decimal = percent, power = value, ratio = simplest form | decimals_percentages, number_properties, fractions_ratios, ratio_rates |
| Sort into bins | category | classifying: prime or composite, square or not, factor or not, half or not half | number_properties, decimals_percentages, angles_triangles, plane_transformations (later) |
| Word builder / Word grid | word | vocabulary: prime, factor, index, ratio, percent | all topics, light use |
| Tug of war | mcq | head to head quiz | no deep link in Ranger yet |
| Wind-up dash, Parcel train, Sudoku, Blockfall etc. | not checked | no question link verified | do not list for maths until checked |

## Playlist per topic (first to last)
- number_properties: Sort into bins, Domino chain, Bridge builder, Balloon pop, Memory match, Judge bot
- decimals_percentages: Memory match, Balloon pop, Domino chain (ordering), Bridge builder, Judge bot, Sort into bins
- ratio_rates: Memory match, Domino chain, Balloon pop, Door runner, Sort into bins
- new topics later: area_perimeter_time (Balloon pop, Bridge builder, Memory match), probability_experiments (Sort into bins, Balloon pop), plane_transformations (Sort into bins, Memory match), data_displays (Sort into bins, Balloon pop)

## Engagement for 12 to 13 year olds (checklist for batch 2 onwards)
- Short rounds (10 questions or less), a clear goal (stars per round), streak chip, fast feedback, small celebration, a hint after a wrong answer.
- Already there (checked live 22 Nov and 15 Dec): streaks and stars in Judge bot, hints in Domino chain, Hint (H) in several games. Not checked: hints after a wrong answer in Balloon pop and Door runner; add if missing (game change in game-factory, one game at a time).
- Not done yet: the playlist order in code (needs a change in the web topic screen or the games-web overlay), and the Year 7 art (Figma). Both are listed as next steps.

## Update 16 Dec 2026 (checked in code)
- Hints after a wrong answer: DONE already. Balloon pop uses the shared choice kit (`game_core/lib/kit/choice_game.dart`, shows the item's explanation after a wrong pick); Door runner shows "Not quite. The answer was ..." plus the explanation. Nothing to build.
- Playlist order in code: DECISION: not built. The web is game-first (the student picks a game, the topic defaults to the next unknown one; `craft_shell.dart` has no per-topic game list). The table above stays a guide for choosing which games to promote and which content to write. A per-topic list would be a new screen: held for the owner.
