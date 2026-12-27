# Year 9 maths content build (private, running note)

Owner, 28 Dec 2026: make 90 to 100 Year 9 topics from the owner's screenshots and the official site, following `game-content/docs/content-rules.md`. Built the way Year 8 was ([y8-content-build.md](y8-content-build.md)): 15 groups, 96 activities (act_0170 to act_0265) in `game-content/hierarchy.yaml`, one sub agent per group. All 23 Year 9 content descriptions have at least one activity (checked against published summaries of the codes, not the official wording word for word).

## State, 28 Dec 2026 (AEDT)
- 96 packs, 14,450 questions, 96 draft lessons, staged in game-content `staging/y9/`. NOT registered: hidden until the owner switches them on. The five old Year 9 packs stay live.
- Checks: every `check_y9_oNN.py --require20` 0 errors; `scripts/gen/verify_y9.py` (real Dart tool) OK; hierarchy check 0 problems; leak check 0. No browser checks (owner).
- Every activity has at least 20 multiple-choice and 20 number questions at CS1 in each of easy, medium and hard. Per group notes: `game-content/docs/outcome-builds/y9-outcome-NN.md`.

## Switching on (owner decision)
`python3 scripts/gen/activate_y7.py --year 9 act_0170 ... act_0265`, then `bash scripts/cli.sh validate packs`, push game-content, move the pin, run deploy-games-web.

## Notes
- Some diagrams have no figure kind yet (curves, box plots, Venn and tree diagrams, solids, sectors); tables, dots and words stand in.
- Check the game fonts show the cube root sign and superscript n (indices group).
- No topic art yet for the new ids.
