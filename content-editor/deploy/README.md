# Editor deploy (GitHub Actions builds, the VPS runs a container)

The editor code is `content-editor/` in `ya-spark/game-studio`, with the workflow `deploy-editor` (`.github/workflows/deploy-editor.yml`),
so the VPS secrets stay there only. It builds the checker `content_cli` with Dart, runs the Node tests, then `scripts/deploy-editor.sh`
copies a bundle to the VPS over SSH (same `VPS_SSH_*` login as the games deploy, no sudo), builds the image
`amc-editor`, starts the container `amc-editor` with `docker compose up -d`, checks it is healthy and puts the previous image
back if it is not. It starts by hand (owner only), when `content-editor/**` changes, or when the `game-content` pin moves. It touches only the
`amc-editor` container, image and its two volumes. If `/etc/amc/auth` is missing the run ends green with a warning and
starts nothing.

**No GitHub token on the VPS.** The workflow checks out `game-content` main on the runner and uploads it as a git bundle; the
VPS loads it into the editor's working copy (`node server.js sync`) with the editor stopped. If edits saved in the editor are
not published yet it refuses before changing anything (red run): run `publish-content-edits` in game-studio first (it reads
the edits over SSH, commits them to `game-content` as `Content editor`, runs the checker, pushes, moves the pin).

## Owner steps (once)
1. Nothing to do for GitHub: no token is used. (`/etc/amc/github-token` from the first design can be deleted.)
2. In game-studio on GitHub: Actions > deploy-editor > Run workflow. It builds the image and warns that `/etc/amc/auth` is missing.
3. On the VPS, make the password line (asks for a user name and a password twice, 16+ characters advised; writes `/etc/amc/auth`, mode 0600):
   `docker run --rm -it --user "$(stat -c %u:%g /etc/amc)" -v /etc/amc:/etc/amc amc-editor:latest node server.js hash-password /etc/amc/auth`
4. Add `Caddyfile.snippet` to the activemindcraft.com block of the Caddy config and reload Caddy.
5. Run the deploy-editor workflow again (step 2), then open `https://activemindcraft.com/editor/` and sign in.

The container runs as the owner of `/etc/amc` (mode 0700, so the SSH user cannot look inside it: the deploy checks the file through docker), so both files must belong to that user (the deploy checks this and says what to fix).
Check it: `docker ps --filter name=amc-editor`, `docker logs amc-editor`, edit log `docker exec amc-editor cat /var/log/amc/edits.log`.
Unpublished edits: `docker exec amc-editor node server.js unpublished`.
