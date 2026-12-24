#!/usr/bin/env bash
# Update the site to a commit on main and build the containers again. Run it on the server,
# by hand or from the Deploy workflow over SSH (see docs/deploy.md).
#
#   deploy/update.sh            update to the latest origin/main
#   deploy/update.sh <sha>      update to that commit, which must be on main
#
# Over SSH, the forced command of the key runs this script. The commit that the workflow
# sends is in SSH_ORIGINAL_COMMAND. The files of Compose and the profiles (backup) come
# from COMPOSE_FILE and COMPOSE_PROFILES in .env, so each update builds the same services.
#
# The body is in braces, so bash reads the full script before it runs it.
# The update can replace this file, and that must not change what runs.
{
  set -euo pipefail

  cd "$(dirname "$0")/.."

  target="${1:-${SSH_ORIGINAL_COMMAND:-}}"
  if [[ -n "$target" && ! "$target" =~ ^[0-9a-f]{40}$ ]]; then
    echo "Expected a full commit SHA of 40 characters. Got: $target" >&2
    exit 2
  fi

  # One update at a time, also when a manual run and an automatic run start together.
  exec 9>/tmp/family-site-deploy.lock
  flock -w 900 9

  echo "==> Fetching main"
  git fetch --quiet origin main
  target="${target:-$(git rev-parse origin/main)}"

  if ! git merge-base --is-ancestor "$target" origin/main; then
    echo "Commit $target is not on main. Nothing changed." >&2
    exit 3
  fi
  # A later update possibly ran while this one waited.
  if git merge-base --is-ancestor "$target" HEAD && [[ "$(git rev-parse HEAD)" != "$target" ]]; then
    echo "==> The site already runs a newer commit ($(git log -1 --format='%h %s')). Nothing to do."
    exit 0
  fi

  git merge --ff-only --quiet "$target"
  echo "    now at $(git log -1 --format='%h %s')"

  echo "==> Building and starting the containers"
  # The app applies the changes of the database when it starts.
  docker compose up -d --build --wait --wait-timeout 300

  echo "==> Removing old image layers"
  docker image prune -f >/dev/null

  echo "==> Done"
  docker compose ps --format '    {{.Service}}: {{.Status}}'
  exit 0
}
