# Player avatars (owner, 19 Dec 2026)

- Status: ART DONE 2:58 AM AEDT 19 Dec 2026 (12 avatars, SVG). Not wired: needs Flutter (and the web shell).
- Owner's words: "Also give a random avatar to start with. The user can choose from multiple avatars. Create a few to start with. It should be good looking for teenager kids." Players are tags like gamer482 (no names); the avatar shows in the small round chip in the top bar and in the picker list.
- Rules kept: no living beings (robots, planet, rocket, gems, gadgets, emblems), no text, no branding, nothing about the curriculum. Self-made SVG, licence line in `game-factory/game_core/assets/LICENSES.md`.

## Where
`game-factory/game_core/assets/avatars/` (game_core is the shared engine package, so the web shell and every game read one copy):
`avatar_01.svg` to `avatar_12.svg`, `avatars.json` (id, file, alt, accent), `preview/avatars-preview.html` and `.png` (contact sheet at 96, 64 and 40 px, dark and light; not an app asset).
Each file is 128x128, a full circle with a 4 px margin; the subject stays inside about radius 46, so a circular crop is safe. Gradient ids are prefixed per file (`a01_`...), so several can sit in one page.

## The 12
01 cyan robot with visor; 02 golden one-eyed robot; 03 pink retro robot; 04 lime hexagon robot helmet; 05 violet ringed planet; 06 white rocket on a red sky; 07 blue diamond; 08 emerald crystal cluster; 09 orange game controller; 10 silver headphones; 11 magenta hexagon with lightning bolt; 12 teal chevron stack with gold spark.

## What the Flutter session does (not done here: no Dart or pubspec change)
1. `game-factory/game_core/pubspec.yaml`, under `flutter: assets:` add `- assets/avatars/` (non-recursive: `preview/` stays out). Games and the web shell reach it as `packages/game_core/assets/avatars/avatar_01.svg`.
2. Add `flutter_svg` to `game_core` (and the web shell) if not present (check `docs/DECISIONS.md`/licence first); flutter_svg supports these files (only gradients, clipPath, basic shapes: no filters or masks).
3. Load `avatars.json` once (id list, alt text for `Semantics`, accent for chip ring). Chip: 40 px round, `ClipOval`, ring in the accent colour; picker: grid at 64 or 96 px with the same alt text.
4. Test IDs in `lib/ui/test_ids.dart` for the chip, the picker and each avatar (`avatar.chip`, `avatar.option.01` ...).

## Rules
- Random start: a new player gets a random avatar not yet used by another player on this device; if all 12 are used, any random one.
- The picker shows all 12; a player may pick one already used (no lock).
- The avatar id (for example `avatar_07`) is stored with the player locally, next to the gamer tag; never sent anywhere (no backend).
- A guest (not saved) gets a random avatar for the session only.
- Changing the art later: keep the ids and file names so saved players keep their avatar.
