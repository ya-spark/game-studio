# Y7 maths games: fun audit (16 Dec 2026)

Method: read the screen code in `game-factory/games/<game>/lib/src` and `game_core/lib/kit/choice_game.dart`, judged as a 12 year old. **From reading code, not played.** Counts are from searching the code (animation, painter, streak, stars, timer, sound or haptic words). Docs only; no code changed.

Shared facts: the kit has no sound for mini games (only Sort into bins calls haptics). No game has particles except Sort into bins (confetti), Judge bot (confetti on a streak) and Domino chain (sparks). Phone 390x844 and landscape 844x390 not tested here; the games use the responsive layout helpers, so fit is likely but unchecked.

| Game | Verdict | Why (from the code) | Best next upgrade |
|---|---|---|---|
| Sort into bins | fun (new) | Redesigned 16 Dec (ac0efde): robot sorter, belt slide, bins with lids, confetti, combo, haptics. | Add sound cues and a boss round every 5th item. |
| Door runner | fun | Perspective floor, doors rushing at you, screen shake on a miss, streak and stars, race mode. | Add a short win/lose celebration and pop on correct door. |
| Judge bot | fun | Drawn judge robot with eye timer ring, true/false lamps, ticket, confetti each streak of bulbs, stars. | Add a "gavel" shake on a wrong call and sound. |
| Bridge builder | fun | Drawn robot, bridge scene, build a sum to a target, timer bar, stars at the flag. | Plank-drop tween and a small flag burst when the bridge closes. |
| Domino chain | fun | Drawn dominoes with pips, wobble and spark effect when wrong, timer, stages, stars. | Chain-fall animation when solved (dominoes tip one by one). |
| Tug of war | OK | Painted rope with shapes at the ends and a marker, rounds won and lost; no streak, no shake. | Rope jerk tween on each answer, streak chip, win burst. |
| Balloon pop | OK | Balloons rise on a timer, shared kit gives streak and stars; balloons are plain shapes, no pop effect. | Pop burst and wobble, painted balloons with shine, near-miss "swoosh". |
| Memory match | plain | Cards are an `AnimatedContainer`, no painter, no streak or combo, no celebration beyond stars. | Real flip tween, match glow and pop, combo chip, themed card backs. |
| Word builder | plain | Letter tiles and text, streak counter only, no animation or art in the screen code. | Tiles that snap in with a bounce, countdown, word-found burst. |
| Word grid | plain | A grid and word list; check marks only, no tween, no painter. | Highlight sweep when a word is found, theme art, timer and streak chip. |
| Flash review | plain | Card flip with "I knew it" / "Not yet"; no animation at all, no timer by design (study mode). | Slide-and-flip tween, a progress path, a small end star count. Keep it calm. |

## Redesign order (plain games first)
1. Memory match: the best fit for fraction = decimal = percent, and the flattest screen of the playlist (Y7 topics rank it first for two topics).
2. Word builder and Word grid (do together, same tile feel): no motion or art at all, but light use only.
3. Balloon pop (and the shared choice kit): the kit lifts Shooter, Tug of war and Cloze fix too, so one pop and streak upgrade pays several times.
4. Tug of war: already has a rope painter; a few effects would make it good.
5. Flash review: last, because study mode should stay calm.

## Most engaging today
Sort into bins (new) is the most engaging, with Door runner next.

## Notes
- Do all art in code, flat style, toys, robots, shapes and objects only; no people or animals.
- Sound is missing everywhere in the mini games; one shared cue set in the kit would help every game.
- Needs a played check at 390x844 and 844x390 before judging fit.
