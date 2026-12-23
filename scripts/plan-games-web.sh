#!/usr/bin/env bash
# Which live web games are behind? Run by deploy-games-web after the submodules are on their `main`.
# For each build in games-web/games.yaml (slug = build id y0, y7, y11, p1, p2) that already has a build on the site, compare the commits in its
# https://<domain>/_b/<id>/build-info.json (W8; before the first W8 deploy: the old public path of the build, `legacy:` in games-web/games.yaml) (app commit, games-web commit) with the checked-out `main` of its app
# repo (apps/<repo name>) and of games-web. Prints the slugs to rebuild, space separated (nothing = up to date).
# A slug with no build on the site is NOT picked up (a new game is deployed by hand once first). Safe to run any
# number of times: it only looks at what is live, so a deploy that was replaced in the queue is caught by the next one.
# Env: ROOT (game-studio checkout, default: this repo), SITE (default https://activemindcraft.com, the games are at the root).
set -euo pipefail
ROOT="${ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
SITE="${SITE:-https://activemindcraft.com}"
YAML="$ROOT/games-web/games.yaml"
[ -f "$YAML" ] || { echo "no games-web/games.yaml" >&2; exit 1; }
WEB_TIP="$(git -C "$ROOT/games-web" rev-parse HEAD)"
# The last commit that changed content, not the repo HEAD: a docs or script commit in game-content leaves it the same.
CONTENT_TIP="$(git -C "$ROOT/game-content" log -1 --format=%H -- packs skills.yaml topics.yaml skill_names.yaml catalogue.yaml catalogue.json 2>/dev/null || true)"
# build-info.json of build $1 ($2 = its old public address): the internal path first, then the old one.
info_of() {
  local i
  i="$(curl -fsS -m 20 "$SITE/_b/$1/build-info.json" 2>/dev/null || true)"
  [[ "$i" == '{"slug"'* ]] || i="$(curl -fsS -m 20 "$SITE/${2:-$1}/build-info.json" 2>/dev/null || true)"
  printf '%s' "$i"
}
# The site does not answer (timeout, refused, 5xx): nothing can be compared, and "no answer" must not read as "up to date"
# (23 Dec 2026: a deploy was skipped that way). Rebuild every `live: true` build; a server that is really down then fails loudly.
code=000
for try in 1 2 3; do
  code="$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE/" || true)"
  [[ "$code" =~ ^[234] ]] && break
  sleep "${RETRY_WAIT:-10}"
done
if ! [[ "$code" =~ ^[234] ]]; then
  echo "$SITE does not answer (HTTP $code): rebuilding every live game" >&2
  awk '$1=="-" && $2=="slug:" {s=$3} $1=="live:" && $2=="true" {printf "%s%s", sep, s; sep=" "} END {print ""}' "$YAML"
  exit 0
fi
out=()
while read -r slug repo family legacy; do
  info="$(info_of "$slug" "$legacy")"
  [[ "$info" == '{"slug"'* ]] || continue   # not live yet: leave it to a manual first deploy
  live_app="$(sed -n 's/.*"appCommit":"\([0-9a-f]*\)".*/\1/p' <<<"$info")"
  live_web="$(sed -n 's/.*"gamesWebCommit":"\([0-9a-f]*\)".*/\1/p' <<<"$info")"
  app_tip="$(git -C "$ROOT/apps/${repo#*/}" rev-parse HEAD)"
  # Craft builds also take packs from game-content (merge_game_content.py): a new game-content commit makes them behind.
  live_content="$(sed -n 's/.*"contentCommit":"\([0-9a-f]*\)".*/\1/p' <<<"$info")"
  content_behind=no
  if [ "$family" = craft ] && [ -n "$CONTENT_TIP" ] && [ "$live_content" != "$CONTENT_TIP" ]; then content_behind=yes; fi
  if [ "$live_app" != "$app_tip" ] || [ "$live_web" != "$WEB_TIP" ] || [ "$content_behind" = yes ]; then out+=("$slug"); fi
done < <(awk '$1=="-" && $2=="slug:" {s=$3; l=$3} $1=="legacy:" {l=$2} $1=="app:" {a=$2} $1=="family:" {print s, a, $2, l}' "$YAML")
# A site page (site/trail.html, or the games list /go/ when site/under-development.html exists) that is in games-web but not
# live (a partial deploy once dropped trail.html, 404): rebuild one live game, which also replaces the site pages.
missing=no
if [ "${#out[@]}" -eq 0 ] && [ -f "$ROOT/games-web/site/trail.html" ]; then
  if [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE/trail.html" || true)" = 404 ]; then missing=yes; fi
fi
if [ "${#out[@]}" -eq 0 ] && [ "$missing" = no ] && [ -f "$ROOT/games-web/site/report.html" ]; then
  if [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE/report.html" || true)" = 404 ]; then missing=yes; fi
fi
if [ "${#out[@]}" -eq 0 ] && [ "$missing" = no ] && [ -f "$ROOT/games-web/site/under-development.html" ]; then
  if [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE/go/" || true)" = 404 ]; then missing=yes; fi
fi
if [ "${#out[@]}" -eq 0 ]; then
  if [ "$missing" = yes ]; then
    first="$(awk '$1=="-" && $2=="slug:" {print $3}' "$YAML" | while read -r s; do
      curl -fsS -m 20 "$SITE/_b/$s/build-info.json" 2>/dev/null | grep -q '^{"slug"' && { echo "$s"; break; }
    done)"
    [ -n "$first" ] && out+=("$first")
  fi
fi
echo "${out[*]:-}"
