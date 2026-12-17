#!/usr/bin/env bash
# Builds the compiled content checker (game-factory game_core content_cli, pure Dart, no Flutter needed).
#   content-editor/build-checker.sh [OUT]      OUT defaults to ./content_cli
# Env: FACTORY_DIR (a game-factory checkout at the commit in game-content/factory.lock; default ../game-factory
#      the game-factory submodule of game-studio), DART (the dart binary, default `dart`, Dart SDK 3.14 or newer).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
FACTORY_DIR="${FACTORY_DIR:-$HERE/../game-factory}"
DART="${DART:-dart}"
OUT="$(realpath -m "${1:-content_cli}")"
CORE="$(realpath "$FACTORY_DIR/game_core")"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/bin"
ln -s "$CORE/lib" "$W/lib"
cp "$CORE/bin/content_cli.dart" "$W/bin/"
# game_core's own pubspec needs Flutter; the engine and the tool need only these three packages.
cat > "$W/pubspec.yaml" <<'P'
name: game_core
environment:
  sdk: ^3.13.0
dependencies:
  yaml: ^3.1.4
  crypto: ^3.0.8
  cryptography: ^2.9.0
P
(cd "$W" && "$DART" pub get >/dev/null && "$DART" compile exe bin/content_cli.dart -o "$OUT")
echo "built $OUT"
