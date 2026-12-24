#!/bin/sh
# The backup worker.
#
#   (no argument)    make a backup each day at BACKUP_HOUR
#   once             make one backup now
#   list             list the backups in the backup folder
#   restore FILE     put the database and the media back from a backup
set -eu

log() {
  printf '[%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

case "${1:-}" in
  once)
    exec backup.sh
    ;;
  list)
    found=no
    for file in "${BACKUP_DIR:-/backups}"/family-site-*.tar "${BACKUP_DIR:-/backups}"/family-site-*.tar.enc; do
      if [ -f "$file" ]; then
        basename "$file"
        found=yes
      fi
    done
    if [ "$found" = no ]; then
      echo "No backups yet."
    fi
    exit 0
    ;;
  restore)
    shift
    exec restore.sh "$@"
    ;;
  "")
    ;;
  *)
    echo "Unknown command: $1. Use: once, list, restore FILE." >&2
    exit 2
    ;;
esac

hour="${BACKUP_HOUR:-3}"
case "$hour" in
  [0-9] | 1[0-9] | 2[0-3]) ;;
  *)
    log "BACKUP_HOUR must be a number from 0 to 23. It is: $hour"
    exit 2
    ;;
esac

log "The backup runs each day at ${hour}:00 (${TZ:-UTC})."
while true; do
  # The seconds until the next time that the clock shows the hour.
  now=$(date '+%s')
  today=$(date '+%Y-%m-%d')
  next=$(date -d "${today} ${hour}:00:00" '+%s')
  if [ "$next" -le "$now" ]; then
    next=$((next + 86400))
  fi
  sleep $((next - now))
  if ! backup.sh; then
    log "The backup failed. The worker tries again tomorrow."
  fi
done
