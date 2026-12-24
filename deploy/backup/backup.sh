#!/bin/sh
# Makes one backup: the database and the media in one file in BACKUP_DIR.
# The file is "family-site-<UTC time>.tar", or ".tar.enc" when BACKUP_PASSWORD is set.
set -eu

log() {
  printf '[%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

backup_dir="${BACKUP_DIR:-/backups}"
media_dir="${MEDIA_DIR:-/data/media}"
keep_days="${BACKUP_KEEP_DAYS:-14}"
# Only the owner of the folder reads a backup: it has all the data of the family.
umask 077
stamp="$(date -u '+%Y%m%dT%H%M%SZ')"
name="family-site-${stamp}.tar"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir -p "$backup_dir"

log "Database"
pg_dump "$DATABASE_URL" --format=custom --no-owner --file="$work/database.dump"

log "Media"
if [ -d "$media_dir" ]; then
  tar -cf "$work/media.tar" -C "$media_dir" .
else
  tar -cf "$work/media.tar" -T /dev/null
fi

cat > "$work/manifest.txt" <<MANIFEST
made_at=${stamp}
database=postgres custom format (pg_restore)
media=media.tar
MANIFEST

# The file gets its final name only when it is complete.
tar -cf "$backup_dir/.$name.part" -C "$work" manifest.txt database.dump media.tar
if [ -n "${BACKUP_PASSWORD:-}" ]; then
  openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 \
    -in "$backup_dir/.$name.part" -out "$backup_dir/.$name.enc.part" -pass env:BACKUP_PASSWORD
  rm -f "$backup_dir/.$name.part"
  name="$name.enc"
  mv "$backup_dir/.$name.part" "$backup_dir/$name"
else
  mv "$backup_dir/.$name.part" "$backup_dir/$name"
fi
log "Made $name ($(du -h "$backup_dir/$name" | cut -f1))"

if [ "$keep_days" -gt 0 ]; then
  find "$backup_dir" -maxdepth 1 -name 'family-site-*.tar*' -mtime "+$keep_days" -print -delete |
    while read -r old; do log "Removed the old backup $(basename "$old")"; done
fi

if [ -n "${BACKUP_REMOTE:-}" ]; then
  log "Copy to ${BACKUP_REMOTE}"
  rclone copy "$backup_dir/$name" "$BACKUP_REMOTE"
  if [ "$keep_days" -gt 0 ]; then
    rclone delete "$BACKUP_REMOTE" --include 'family-site-*.tar*' --min-age "${keep_days}d"
  fi
fi

log "The backup is complete."
