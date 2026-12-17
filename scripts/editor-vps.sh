#!/usr/bin/env bash
# Runs one editor command inside the amc-editor container on the VPS, over the same SSH login as the deploys
# (secrets VPS_SSH_*, passed in the environment: SSH_KEY, SSH_HOST, SSH_USER, SSH_KNOWN_HOSTS). The VPS holds no GitHub
# token; the publish-content-edits workflow uses this to read the saved edits and to mark them published.
#   editor-vps.sh export                   prints the edits as JSON with a patch (stdout)
#   editor-vps.sh unpublished [--count]    prints the unpublished edits
#   editor-vps.sh mark-published ID...     remembers that these edits are on GitHub now
set -euo pipefail
cmd="${1:-}"; shift || true
case "$cmd" in
  export|unpublished|mark-published) ;;
  *) echo "usage: $0 export | unpublished [--count] | mark-published ID..." >&2; exit 64 ;;
esac
for a in "$@"; do
  [[ "$a" =~ ^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|--count)$ ]] || { echo "refused argument: $a" >&2; exit 64; }
done
[ -n "${SSH_KEY:-}" ] && [ -n "${SSH_HOST:-}" ] && [ -n "${SSH_USER:-}" ] && [ -n "${SSH_KNOWN_HOSTS:-}" ] \
  || { echo "VPS_SSH_* secrets are not set" >&2; exit 1; }
D="$(mktemp -d)"; trap 'rm -rf "$D"' EXIT
umask 077
printf '%s\n' "$SSH_KEY" > "$D/key"
printf '%s\n' "$SSH_KNOWN_HOSTS" > "$D/known_hosts"
exec ssh -i "$D/key" -o IdentitiesOnly=yes -o BatchMode=yes -o UserKnownHostsFile="$D/known_hosts" -o StrictHostKeyChecking=yes \
  -o ConnectTimeout=20 "$SSH_USER@$SSH_HOST" docker exec amc-editor node server.js "$cmd" "$@"
