#!/usr/bin/env bash
# Tests the VPS side of scripts/deploy-editor.sh with a stubbed docker (and curl): no Docker, no VPS, no network.
#   bash scripts/test-deploy-editor.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$HERE/deploy-editor.sh"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/etc"
fails=0
ok()   { echo "ok   - $1"; }
bad()  { echo "FAIL - $1"; fails=$((fails + 1)); }

# The stub docker: logs every call, behaves by FAKE_* variables.
cat > "$T/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "docker $* [tag=${AMC_IMAGE_TAG:-}]" >> "$FAKE_LOG"
case "$1" in
  build) exit 0 ;;
  volume) [ "${FAKE_VOLUME:-1}" = 1 ] ;;
  inspect)
    case "$*" in
      *Config.Image*) [ "${FAKE_PREV:-1}" = 1 ] && echo "amc-editor:OLD" || exit 1 ;;
      *Health.Status*) echo healthy ;;
    esac ;;
  run)
    case "$*" in
      *"unpublished --count"*) echo "${FAKE_UNPUBLISHED:-0}" ;;
      *"server.js unpublished"*) echo "2026-12-17T10:00:00+11:00  maths_7_fractions_ratios  An edit  (owner)" ;;
      *"server.js sync"*) exit "${FAKE_SYNC_RC:-0}" ;;
      *"amc-editor:"*" -s "*) [ -s "$FAKE_ETC/auth" ] ;;   # the probe: the file exists (only docker can see it)
      *"amc-editor:"*" -r "*) [ "${FAKE_UNREADABLE:-0}" != 1 ] ;;
      *) exit 0 ;;
    esac ;;
  images) printf 'latest\nOLD\nNEW\n' ;;
  *) exit 0 ;;
esac
STUB
printf '#!/bin/sh\nexit 0\n' > "$T/bin/curl"
chmod +x "$T/bin/docker" "$T/bin/curl"

# A deploy directory with the bundle the runner would upload.
fresh() {
  local d="$T/deploy"; rm -rf "$d" "$T/stage"; mkdir -p "$d" "$T/stage/context"
  : > "$T/stage/context/Dockerfile"; : > "$T/stage/docker-compose.yml"; echo bundle > "$T/stage/content.bundle"
  tar -C "$T/stage" -czf "$d/bundle.tgz" .
  : > "$FAKE_LOG"
}
run() { PATH="$T/bin:$PATH" AMC_ETC="$T/etc" bash "$SCRIPT" remote "$T/deploy" NEW 2>&1; }
export FAKE_LOG="$T/log" FAKE_ETC="$T/etc"

echo "pw-hash-line" > "$T/etc/auth"

# 1. normal deploy: stops, loads the bundle, then starts; no token anywhere
fresh; out="$(FAKE_PREV=1 run)" && rc=0 || rc=$?
[ "$rc" = 0 ] && ok "normal deploy exits 0" || bad "normal deploy exit $rc: $out"
grep -q "Healthy" <<<"$out" && ok "healthy" || bad "not healthy: $out"
s="$(grep -n 'docker stop' "$FAKE_LOG" | head -1 | cut -d: -f1)"; l="$(grep -n 'server.js sync /in/content.bundle' "$FAKE_LOG" | head -1 | cut -d: -f1)"; u="$(grep -n 'up -d' "$FAKE_LOG" | head -1 | cut -d: -f1)"
{ [ -n "$s" ] && [ -n "$l" ] && [ -n "$u" ] && [ "$s" -lt "$l" ] && [ "$l" -lt "$u" ]; } && ok "stop, then sync, then up" || bad "order wrong: $s $l $u"
! grep -qi 'token\|askpass' "$FAKE_LOG" && ok "no token mount or askpass in any docker call" || bad "a token appears in the docker calls"
[ ! -e "$T/deploy/content.bundle" ] && ok "bundle removed after the deploy" || bad "bundle left on disk"

# 2. unpublished edits: refuses before touching anything
fresh; out="$(FAKE_UNPUBLISHED=2 run)" && rc=0 || rc=$?
[ "$rc" = 4 ] && ok "unpublished edits: exit 4" || bad "unpublished exit $rc"
grep -q "REFUSED: 2 edit(s)" <<<"$out" && grep -q "publish-content-edits" <<<"$out" && ok "clear message names the workflow" || bad "message: $out"
! grep -q 'docker stop\|server.js sync\|up -d\|up --no-start' "$FAKE_LOG" && ok "nothing stopped, synced or started" || bad "it touched the container"

# 3. edits saved while deploying: sync refuses, the old container comes back
fresh; out="$(FAKE_SYNC_RC=4 run)" && rc=0 || rc=$?
[ "$rc" = 4 ] && ok "sync refusal: exit 4" || bad "sync refusal exit $rc"
grep -q "up -d.*tag=OLD" "$FAKE_LOG" && ok "previous image started again" || bad "previous image not restored"

# 4. sync fails for another reason: fails and restores
fresh; out="$(FAKE_SYNC_RC=1 run)" && rc=0 || rc=$?
[ "$rc" = 1 ] && ok "sync failure: exit 1" || bad "sync failure exit $rc"

# 5. first deploy: no volume, no previous container
fresh; out="$(FAKE_VOLUME=0 FAKE_PREV=0 run)" && rc=0 || rc=$?
[ "$rc" = 0 ] && ok "first deploy exits 0" || bad "first deploy exit $rc: $out"
! grep -q 'unpublished --count' "$FAKE_LOG" && ok "no unpublished check without a volume" || bad "checked a volume that is not there"

# 6. sign-in file missing: warning exit 3, nothing started
rm "$T/etc/auth"; fresh; out="$(run)" && rc=0 || rc=$?
[ "$rc" = 3 ] && ok "auth missing: exit 3 (the caller turns it into a green warning)" || bad "auth missing exit $rc"
! grep -q 'server.js sync\|up -d' "$FAKE_LOG" && ok "auth missing: nothing started" || bad "started without auth"

# 6b. /etc/amc unreadable for the SSH user (0700, owned by another uid): the check goes through docker, not a shell test
echo "pw-hash-line" > "$T/etc/auth"; chmod 000 "$T/etc/auth"; fresh; out="$(run)" && rc=0 || rc=$?
[ "$rc" = 0 ] && ok "auth present but invisible to the shell: deploy goes ahead (checked through docker)" || bad "invisible auth exit $rc: $out"
grep -q "run --rm --user [0-9]*:[0-9]* .*--entrypoint test .* -s " "$FAKE_LOG" && ok "existence probe runs in docker as the owner of the directory" || bad "no docker probe: $(cat "$FAKE_LOG")"
chmod 600 "$T/etc/auth"
fresh; out="$(FAKE_UNREADABLE=1 run)" && rc=0 || rc=$?
{ [ "$rc" = 3 ] && grep -q "must be readable" <<<"$out"; } && ok "auth not readable by its owner: exit 3 with the fix" || bad "unreadable exit $rc: $out"
rm "$T/etc/auth"

# 7. editor-vps.sh: only known commands and edit ids go over SSH, the key is a temporary file
printf '#!/bin/sh\necho "ssh $*" >> "$FAKE_LOG"\n' > "$T/bin/ssh"; chmod +x "$T/bin/ssh"
vps() { PATH="$T/bin:$PATH" SSH_KEY=k SSH_HOST=h SSH_USER=u SSH_KNOWN_HOSTS=kh bash "$HERE/editor-vps.sh" "$@" 2>&1; }
: > "$FAKE_LOG"
vps export >/dev/null && grep -q 'u@h docker exec amc-editor node server.js export' "$FAKE_LOG" && ok "editor-vps export goes to the container" || bad "editor-vps export"
vps mark-published 123e4567-e89b-12d3-a456-426614174000 >/dev/null && ok "editor-vps mark-published takes edit ids" || bad "editor-vps mark-published"
vps mark-published 'x; rm -rf /' >/dev/null && bad "editor-vps accepted a bad argument" || ok "editor-vps refuses a bad argument"
vps rm >/dev/null && bad "editor-vps accepted a bad command" || ok "editor-vps refuses an unknown command"
grep -q 'rm -rf' "$FAKE_LOG" && bad "bad argument reached ssh" || ok "bad input never reached ssh"

# 8. runner side with a stubbed ssh and scp: exit codes of the VPS side become the right workflow results
git init -q "$T/content" && git -C "$T/content" -c user.name=t -c user.email=t@e.test commit -q --allow-empty -m c
cp /bin/true "$T/checker"
printf '#!/bin/sh\ncase "$*" in *"bash -s"*) cat >/dev/null; exit "${FAKE_SSH_RC:-0}";; esac\nexit 0\n' > "$T/bin/ssh"
printf '#!/bin/sh\nexit 0\n' > "$T/bin/scp"; chmod +x "$T/bin/ssh" "$T/bin/scp"
runner() { PATH="$T/bin:$PATH" CONTENT_DIR="$T/content" VPS_HOST=h VPS_USER=u bash "$SCRIPT" "$T/checker" 2>&1; }
out="$(FAKE_SSH_RC=0 runner)" && rc=0 || rc=$?;  [ "$rc" = 0 ] && ok "runner: deployed, exit 0" || bad "runner ok exit $rc: $out"
out="$(FAKE_SSH_RC=4 runner)" && rc=0 || rc=$?;  { [ "$rc" = 1 ] && grep -q '::error title=Deploy refused' <<<"$out"; } && ok "runner: unpublished edits by hand is a red run with the message" || bad "runner refusal exit $rc: $out"
out="$(FAKE_SSH_RC=4 DEPLOY_REFUSAL=warn runner)" && rc=0 || rc=$?; { [ "$rc" = 0 ] && grep -q '::warning title=Deploy skipped' <<<"$out"; } && ok "runner: unpublished edits on a push is a green warning" || bad "runner warn exit $rc: $out"
out="$(FAKE_SSH_RC=3 runner)" && rc=0 || rc=$?;  { [ "$rc" = 0 ] && grep -q '::warning title=Editor not started' <<<"$out"; } && ok "runner: missing auth file is a green warning" || bad "runner not-ready exit $rc: $out"
out="$(FAKE_SSH_RC=1 runner)" && rc=0 || rc=$?;  [ "$rc" = 1 ] && ok "runner: a real failure stays red" || bad "runner failure exit $rc"
out="$(DRY_RUN=1 runner)" && rc=0 || rc=$?; { [ "$rc" = 0 ] && grep -q 'content.bundle' <<<"$out" && grep -q 'Dockerfile' <<<"$out"; } && ok "dry run stages the context and the content bundle" || bad "dry run: $out"

[ "$fails" = 0 ] && echo "all deploy-editor tests passed" || { echo "$fails failed"; exit 1; }
