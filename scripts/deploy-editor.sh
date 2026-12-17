#!/usr/bin/env bash
# Ship the content editor (content-editor) to the VPS and run it in its own container, amc-editor.
# Usage: scripts/deploy-editor.sh <path to the compiled content_cli> [<ssh-alias>]
# The deploy-editor workflow builds content_cli with Dart (content-editor/build-checker.sh), runs the tests, then
# calls this. Like scripts/deploy-games-web.sh: stage a bundle, scp it over the existing VPS_SSH_* login (no sudo), build
# the image on the VPS, `docker compose up -d`, check health, and put the previous image back if the new one is not healthy.
# It only touches the image and container named amc-editor (and its two volumes): never the games or anything else.
# The VPS holds no GitHub token. The runner puts the latest game-content (a git bundle) in the upload; on the VPS the editor
# is stopped, the bundle is loaded into the working copy (node server.js sync) and the container starts again. If saved edits
# are not published yet it refuses before touching anything (exit 4: run the publish-content-edits workflow first).
# If /etc/amc/auth is missing on the VPS (the owner has not finished the VPS steps) it builds the image, starts nothing,
# prints what to do and exits 0 with a warning.
# Env: VPS_HOST, VPS_USER, VPS_SSH_KEY_PATH (as for the games deploy); EDITOR_DEPLOY_PATH (default ~/amc-editor on the
# VPS); DEPLOY_REFUSAL=warn makes the unpublished-edits refusal a green warning (the workflow sets it on a push);
# DRY_RUN=1 stages and checks the bundle only.
# The same file runs on the VPS: `deploy-editor.sh remote <deploy dir> <tag>` (sent over ssh, see the end).
set -euo pipefail

EXIT_NOT_READY=3   # the VPS steps are not finished (a warning, not a failure)
EXIT_UNPUBLISHED=4 # saved edits are not published yet: the deploy refuses (a failure with a clear message)

# ---------------------------------------------------------------- the VPS side
remote_main() {
  local DEPLOY="$1" TAG="$2" IMAGE=amc-editor NAME=amc-editor
  local AUTH="${AMC_ETC:-/etc/amc}/auth"   # AMC_ETC: tests only
  local VOLUME="${AMC_DATA_VOLUME:-amc-editor_amc-data}"
  d() { docker "$@" </dev/null; }

  cd "$DEPLOY"
  rm -rf "${DEPLOY:?}/.build"; mkdir -p "$DEPLOY/.build"
  tar -xzf "$DEPLOY/bundle.tgz" -C "$DEPLOY/.build"; rm -f "$DEPLOY/bundle.tgz"
  cp "$DEPLOY/.build/docker-compose.yml" "$DEPLOY/docker-compose.yml"
  mv "$DEPLOY/.build/content.bundle" "$DEPLOY/content.bundle"
  chmod -R a+rX "$DEPLOY/.build"; chmod a+r "$DEPLOY/content.bundle"
  trap 'rm -f "$DEPLOY/content.bundle"' RETURN

  echo "Building the image $IMAGE:$TAG..."
  d build -t "$IMAGE:$TAG" -t "$IMAGE:latest" "$DEPLOY/.build/context"
  rm -rf "${DEPLOY:?}/.build"

  # The owner's VPS step: the sign-in file. Without it the editor cannot start. (There is no GitHub token on the VPS.)
  # /etc/amc is owned by the container user (0700), so the SSH user cannot see inside it: every check on the file
  # goes through docker, run as the directory's owner. Only stat of the directory itself is done here (it needs no access).
  local ETC="${AMC_ETC:-/etc/amc}" uid gid
  uid="$(stat -c %u "$ETC" 2>/dev/null || true)"; gid="$(stat -c %g "$ETC" 2>/dev/null || true)"
  probe() {   # probe -s|-r: test the auth file inside a throwaway container run as the owner of /etc/amc
    d run --rm --user "$uid:$gid" --network none --cap-drop ALL --entrypoint test \
      -v "$ETC:$ETC:ro" "$IMAGE:$TAG" "$1" "$AUTH"
  }
  if [ -z "$uid" ] || ! probe -s; then
    echo "NOT STARTED: missing on the VPS: $AUTH"
    echo "The image $IMAGE:$TAG is built. Finish the owner steps in content-editor/deploy/README.md"
    echo "(the password line: docker run --rm -it --user \"\$(stat -c %u:%g /etc/amc)\" -v /etc/amc:/etc/amc $IMAGE:latest node server.js hash-password /etc/amc/auth),"
    echo "then run the deploy-editor workflow again."
    return "$EXIT_NOT_READY"
  fi
  if ! probe -r; then
    echo "NOT STARTED: $AUTH must be readable by user $uid:$gid (the owner of $ETC)."
    echo "Fix with: sudo chown $uid:$gid $AUTH && sudo chmod 600 $AUTH, then run the deploy-editor workflow again."
    return "$EXIT_NOT_READY"
  fi

  local prev prev_tag=""
  prev="$(d inspect --type container -f '{{.Config.Image}}' "$NAME" 2>/dev/null || true)"
  [ -n "$prev" ] && prev_tag="${prev#*:}"
  up() { AMC_IMAGE_TAG="$1" AMC_UID="$uid" AMC_GID="$gid" d compose -p amc-editor -f "$DEPLOY/docker-compose.yml" up -d; }
  # One-off container on the data volume (the working copy of game-content): the same image, no network, no secrets.
  oneoff() {
    d run --rm --user "$uid:$gid" --network none --cap-drop ALL --read-only --tmpfs /tmp --entrypoint node \
      -v "$VOLUME:/var/lib/amc" "$@"
  }
  restore() {   # put the container that was running back after a refusal
    [ -n "$prev_tag" ] || return 0
    echo "Starting the previous editor again..."
    up "$prev_tag" || true
  }

  # Edits saved in the editor and not published yet would be lost by loading new content: refuse, touch nothing.
  local n=0
  if d volume inspect "$VOLUME" >/dev/null 2>&1; then
    n="$(oneoff "$IMAGE:$TAG" server.js unpublished --count | tr -dc '0-9')"
    n="${n:-0}"
  fi
  if [ "$n" != 0 ]; then
    echo "REFUSED: $n edit(s) saved in the editor are not published yet. Deploying would lose them."
    oneoff "$IMAGE:$TAG" server.js unpublished || true
    echo "Run the publish-content-edits workflow first (Actions, publish-content-edits, Run workflow), then deploy again."
    return "$EXIT_UNPUBLISHED"
  fi

  # Load the latest game-content (the bundle the runner made) into the working copy, with the editor stopped.
  echo "Stopping $NAME and loading the latest game-content..."
  d stop "$NAME" >/dev/null 2>&1 || true
  AMC_IMAGE_TAG="$TAG" AMC_UID="$uid" AMC_GID="$gid" d compose -p amc-editor -f "$DEPLOY/docker-compose.yml" up --no-start
  local src rc=0
  src="$DEPLOY/content.bundle"
  oneoff -v "$src:/in/content.bundle:ro" "$IMAGE:$TAG" server.js sync /in/content.bundle || rc=$?
  if [ "$rc" -ne 0 ]; then
    if [ "$rc" -eq 4 ]; then echo "REFUSED: edits were saved while the deploy ran; nothing was changed."; else echo "Loading game-content failed (exit $rc)."; fi
    restore
    [ "$rc" -eq 4 ] && return "$EXIT_UNPUBLISHED"
    return 1
  fi

  echo "Starting the container $NAME..."
  up "$TAG"
  local ok=0 status
  for _ in $(seq 1 150); do
    status="$(d inspect --type container -f '{{.State.Health.Status}}' "$NAME" 2>/dev/null || echo none)"
    if [ "$status" = healthy ] && curl -fsS -o /dev/null "http://127.0.0.1:7100/editor/"; then ok=1; break; fi
    sleep 1
  done
  if [ "$ok" != 1 ]; then
    echo "Health check failed (status: ${status:-none}). Last logs:"
    d logs --tail 40 "$NAME" 2>&1 || true
    if [ -n "$prev" ] && [ "$prev_tag" != "$TAG" ] && d image inspect "$prev" >/dev/null 2>&1; then
      echo "Starting the previous image $prev again..."
      up "$prev_tag"
    else
      echo "No previous image: stopping $NAME."
      AMC_IMAGE_TAG="$TAG" AMC_UID="$uid" AMC_GID="$gid" d compose -p amc-editor -f "$DEPLOY/docker-compose.yml" down || true
    fi
    return 1
  fi
  echo "Healthy: $NAME runs $IMAGE:$TAG on 127.0.0.1:7100."
  # Old amc-editor images only (never a global prune: other containers' images are not ours).
  local t
  while read -r t; do d rmi "$IMAGE:$t" || true; done < <(d images "$IMAGE" --format '{{.Tag}}' | grep -v -e "^$TAG\$" -e '^latest$' || true)
}

if [ "${1:-}" = remote ]; then
  shift
  set +e; ( set -e; remote_main "$@" ); rc=$?; set -e   # errexit stays on inside the function
  exit "$rc"
fi

# --------------------------------------------------------------- the runner side
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
EDITOR_SRC="$ROOT_DIR/content-editor"
CHECKER="${1:-}"
[ -n "$CHECKER" ] && [ -s "$CHECKER" ] || { echo "usage: $0 <compiled content_cli> [<ssh-alias>]"; exit 1; }
[ -f "$EDITOR_SRC/Dockerfile" ] || { echo "content-editor/Dockerfile is missing"; exit 1; }
[ "$(head -c 4 "$CHECKER" | od -An -tx1 | tr -d ' ')" = "7f454c46" ] || { echo "$CHECKER is not a Linux program"; exit 1; }

DEPLOY_PATH="${EDITOR_DEPLOY_PATH:-amc-editor}"   # relative paths are under the SSH user's home
TAG="$(date +%Y%m%d%H%M%S)"
STAGE_DIR="$(mktemp -d)"
cleanup() { rm -rf "$STAGE_DIR" "$STAGE_DIR.tgz"; }
trap cleanup EXIT

# The Docker build context: the server code, the web page, the Dockerfile and the checker. No tests, no secrets.
CTX="$STAGE_DIR/context"
mkdir -p "$CTX"
cp -R "$EDITOR_SRC/server.js" "$EDITOR_SRC/lib" "$EDITOR_SRC/web" "$EDITOR_SRC/Dockerfile" "$CTX/"
cp "$CHECKER" "$CTX/content_cli"
cp "$EDITOR_SRC/deploy/docker-compose.yml" "$STAGE_DIR/docker-compose.yml"
chmod -R a+rX "$STAGE_DIR"
chmod 0755 "$CTX/content_cli"
# The latest game-content, with its history (the publish workflow applies edits on top of it): a git bundle of its HEAD.
CONTENT_DIR="${CONTENT_DIR:-$ROOT_DIR/game-content}"
[ "$(git -C "$CONTENT_DIR" rev-parse --is-shallow-repository)" = false ] \
  || { echo "game-content is a shallow checkout; check it out with fetch-depth: 0"; exit 1; }
git -C "$CONTENT_DIR" bundle create "$STAGE_DIR/content.bundle" HEAD >/dev/null 2>&1 || { echo "cannot bundle game-content"; exit 1; }
echo "game-content at $(git -C "$CONTENT_DIR" rev-parse --short HEAD)"
tar -C "$STAGE_DIR" -czf "$STAGE_DIR.tgz" .

if [ -n "${DRY_RUN:-}" ]; then
  echo "DRY_RUN: bundle staged ($(du -h "$STAGE_DIR.tgz" | cut -f1)): $(cd "$STAGE_DIR" && find . -type f | sort | tr '\n' ' ')"
  bash -n "$0" && echo "DRY_RUN: script syntax ok; nothing uploaded."
  exit 0
fi

VPS_HOST="${2:-${VPS_HOST:-}}"
[ -n "$VPS_HOST" ] || { echo "No target (set VPS_HOST)"; exit 1; }
SSH_OPTS=(-o BatchMode=yes)
if [ -n "${VPS_SSH_KEY_PATH:-}" ]; then
  [ -f "$VPS_SSH_KEY_PATH" ] || { echo "VPS_SSH_KEY_PATH is not a file"; exit 1; }
  SSH_OPTS=(-i "$VPS_SSH_KEY_PATH" -o IdentitiesOnly=yes -o BatchMode=yes)
fi
if [ -n "${VPS_USER:-}" ]; then SSH_TARGET="${VPS_USER}@${VPS_HOST}"; else SSH_TARGET="$VPS_HOST"; fi

echo "Checking SSH access and Docker on $SSH_TARGET..."
ssh "${SSH_OPTS[@]}" -o ConnectTimeout=15 "$SSH_TARGET" "docker compose version >/dev/null && docker info >/dev/null"
echo "Uploading the editor bundle..."
ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "mkdir -p '$DEPLOY_PATH'"
scp "${SSH_OPTS[@]}" "$STAGE_DIR.tgz" "$SSH_TARGET:$DEPLOY_PATH/bundle.tgz"

echo "Building the image and starting the container on the VPS..."
rc=0
# This same file is the VPS-side script: it is read from stdin by bash there ("remote" runs remote_main).
ssh "${SSH_OPTS[@]}" "$SSH_TARGET" bash -s -- remote "\$HOME/$DEPLOY_PATH" "$TAG" < "$0" || rc=$?
if [ "$rc" -eq "$EXIT_UNPUBLISHED" ]; then
  if [ "${DEPLOY_REFUSAL:-fail}" = warn ]; then
    echo "::warning title=Deploy skipped: unpublished edits::Edits saved in the editor are not published yet; deploying would lose them. Nothing on the VPS was changed. Run publish-content-edits; the pin move it makes deploys the editor again."
    exit 0
  fi
  echo "::error title=Deploy refused: unpublished edits::Edits saved in the editor are not published yet; deploying would lose them. Run the publish-content-edits workflow first, then deploy again. Nothing on the VPS was changed."
  exit 1
fi
if [ "$rc" -eq "$EXIT_NOT_READY" ]; then
  echo "::warning title=Editor not started::The VPS steps are not finished (/etc/amc/auth is missing or unreadable). The image is built; see the lines above and content-editor/deploy/README.md."
  echo "WARNING: the editor was built but not started (VPS steps not finished). Not a failure."
  exit 0
fi
[ "$rc" -eq 0 ] || exit "$rc"
echo "Deployed the editor. Caddy routes https://${DOMAIN:-activemindcraft.com}/editor/* to 127.0.0.1:7100."
