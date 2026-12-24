#!/bin/sh
# Puts the database and the media back from one backup file.
# Stop the app first: the restore replaces all that the site has now.
#
#   restore.sh FILE         FILE is a name in BACKUP_DIR, or a full path
#   restore.sh --yes FILE   does not ask
set -eu

log() {
  printf '[%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

sure=no
if [ "${1:-}" = "--yes" ]; then
  sure=yes
  shift
fi
file="${1:-}"
if [ -z "$file" ]; then
  echo "Give the backup file: restore FILE" >&2
  exit 2
fi
case "$file" in
  /*) ;;
  *) file="${BACKUP_DIR:-/backups}/$file" ;;
esac
if [ ! -f "$file" ]; then
  echo "No such backup: $file" >&2
  exit 2
fi

media_dir="${MEDIA_DIR:-/data/media}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [ "$sure" != "yes" ]; then
  printf 'This replaces the database and the media of the site with %s.\nType "restore" to continue: ' "$(basename "$file")"
  read -r answer
  if [ "$answer" != "restore" ]; then
    echo "Nothing changed."
    exit 1
  fi
fi

case "$file" in
  *.enc)
    if [ -z "${BACKUP_PASSWORD:-}" ]; then
      echo "This backup is encrypted. Set BACKUP_PASSWORD to the password of that time." >&2
      exit 2
    fi
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
      -in "$file" -out "$work/backup.tar" -pass env:BACKUP_PASSWORD
    ;;
  *)
    cp "$file" "$work/backup.tar"
    ;;
esac

tar -xf "$work/backup.tar" -C "$work"
rm -f "$work/backup.tar"
if [ ! -f "$work/database.dump" ] || [ ! -f "$work/media.tar" ]; then
  echo "This file is not a backup of the family site." >&2
  exit 2
fi

# The dump becomes SQL text first. A bad dump stops here, before a change to the site.
pg_restore --no-owner --no-acl -f "$work/database.sql" "$work/database.dump"
tar -tf "$work/media.tar" > /dev/null

log "Database"
# All tables of the site go, and the tables of the backup come in their place.
# One transaction does the two steps: if a step fails, the site keeps what it has.
# The schema "drizzle" has the list of the database changes that the app applied.
psql -X -q -v ON_ERROR_STOP=1 --single-transaction \
  -c 'SET client_min_messages = warning' \
  -c 'DROP SCHEMA IF EXISTS drizzle CASCADE' \
  -c 'DROP SCHEMA IF EXISTS public CASCADE' \
  -c 'CREATE SCHEMA public' \
  -f "$work/database.sql" \
  "$DATABASE_URL" > /dev/null

log "Media"
# The files of the backup go to a new folder first. Then they replace the files of the site.
mkdir -p "$media_dir"
rm -rf "$media_dir/.restore"
mkdir "$media_dir/.restore"
tar -xf "$work/media.tar" -C "$media_dir/.restore"
find "$media_dir" -mindepth 1 -maxdepth 1 ! -name .restore -exec rm -rf {} +
find "$media_dir/.restore" -mindepth 1 -maxdepth 1 -exec mv {} "$media_dir/" \;
rmdir "$media_dir/.restore"

log "The restore is complete. Start the app again."
