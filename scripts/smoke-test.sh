#!/usr/bin/env bash
# A test of the production containers on one computer, with no HTTPS.
# It builds the images, starts the site on a local port, asks for some pages,
# makes a backup, damages the data and puts the backup back. CI runs it.
#
#   scripts/smoke-test.sh          run the test, then remove the containers and the data
#   KEEP=1 scripts/smoke-test.sh   keep the site, at http://localhost:8085
#   BUILD=0 scripts/smoke-test.sh  use the images APP_IMAGE and BACKUP_IMAGE as they are
set -euo pipefail

cd "$(dirname "$0")/.."

port="${SMOKE_PORT:-8085}"
work="$(mktemp -d)"
env_file="$work/.env"
url="http://127.0.0.1:$port"

cat > "$env_file" <<ENV
COMPOSE_PROJECT_NAME=family-site-smoke
COMPOSE_FILE=compose.yaml:deploy/compose.port.yaml
COMPOSE_PROFILES=backup
APP_DOMAIN=localhost
APP_PORT=$port
PUBLIC_URL=http://localhost:$port
POSTGRES_PASSWORD=$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
SMTP_HOST=smtp.invalid
MAIL_FROM=Family site <family@localhost>
BACKUP_FOLDER=$work/backups
BACKUP_PASSWORD=a-password-for-the-test-only
APP_IMAGE=${APP_IMAGE:-family-site:smoke}
BACKUP_IMAGE=${BACKUP_IMAGE:-family-site-backup:smoke}
ENV
mkdir -p "$work/backups"

compose() {
  docker compose --env-file "$env_file" "$@"
}
sql() {
  compose exec -T db psql -U app -d app -At -c "$1"
}
step() {
  printf '\n==> %s\n' "$*"
}
fail() {
  echo "FAILED: $*" >&2
  exit 1
}

finish() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo
    echo "---- The logs of the containers ----"
    compose logs --no-color --tail 80 || true
  fi
  if [ "${KEEP:-0}" = "1" ] && [ "$status" -eq 0 ]; then
    echo "The site stays at http://localhost:$port. To remove it:"
    echo "  docker compose --env-file $env_file down -v"
  else
    compose down -v --remove-orphans > /dev/null 2>&1 || true
    # The backup worker made its files as root.
    docker run --rm -v "$work:/w" alpine:3 rm -rf /w/backups > /dev/null 2>&1 || true
    rm -rf "$work"
  fi
  exit "$status"
}
trap finish EXIT

step "Start the containers"
if [ "${BUILD:-1}" = "1" ]; then
  compose up -d --build --wait --wait-timeout 300
else
  compose up -d --no-build --wait --wait-timeout 300
fi

step "The app answers"
health="$(curl -fsS "$url/api/trpc/health")"
grep -q '"status":"ok"' <<< "$health" || fail "The health answer is: $health"
headers="$(curl -fsS -D - -o /dev/null "$url/")"
for header in "content-security-policy: default-src 'self'" "x-frame-options: DENY" \
  "x-content-type-options: nosniff" "x-robots-tag: noindex, nofollow" "cache-control: no-cache"; do
  grep -qi "^$header" <<< "$headers" || fail "The home page has no header \"$header\"."
done
curl -fsS -o /dev/null "$url/stories/some-page" || fail "A page address did not get the web app."
manifest="$(curl -fsS "$url/api/app/manifest.webmanifest")"
grep -q '"icons"' <<< "$manifest" || fail "No manifest."
curl -fsS -o "$work/icon.png" "$url/api/app/icon-192.png"
[ "$(head -c 4 "$work/icon.png" | od -An -c | tr -d ' ')" = '211PNG' ] || fail "The icon is not a PNG."
page="$(curl -fsS "$url/")"
asset="$(grep -o '/assets/[^"]*\.js' <<< "$page" | head -1)"
headers="$(curl -fsS -D - -o /dev/null "$url$asset")"
grep -qi '^cache-control: public, max-age=31536000, immutable' <<< "$headers" ||
  fail "A built file has no long cache."
log="$(compose logs app)"
grep -q 'To set it up, open http://localhost' <<< "$log" || fail "The log has no setup link."
echo "ok"

step "The file system of the app is read-only, and the media folder is not"
compose exec -T app sh -c '! touch /app/x 2> /dev/null' || fail "The app can write to /app."
compose exec -T app sh -c 'touch /data/media/x && rm /data/media/x' || fail "The app cannot write media."
echo "ok"

step "A backup and a restore"
sql "insert into family (name) values ('The Smoke Family')" > /dev/null
compose exec -T app sh -c 'mkdir -p /data/media/test && echo kept > /data/media/test/file.txt'
compose run --rm -T backup once
list="$(compose run --rm -T backup list)"
file="$(grep '^family-site-.*\.tar\.enc$' <<< "$list" | tail -1)"
[ -n "$file" ] || fail "The backup made no file."
# The damage: the data goes, and the database gets a table that the backup does not have.
sql "delete from family" > /dev/null
sql "create table later_table (id integer)" > /dev/null
compose exec -T app sh -c 'rm -rf /data/media/test && mkdir /data/media/later && echo x > /data/media/later/file.txt'
compose stop app > /dev/null
if echo "no" | compose run --rm -T backup restore "$file" > /dev/null 2>&1; then
  fail "The restore did not wait for the word \"restore\"."
fi
compose run --rm -T backup restore --yes "$file"
compose up -d --no-build --wait --wait-timeout 120 app > /dev/null 2>&1 || fail "The app did not start after the restore."
[ "$(sql "select name from family")" = "The Smoke Family" ] || fail "The database did not come back."
[ "$(sql "select count(*) from pg_tables where tablename = 'later_table'")" = "0" ] ||
  fail "The restore kept a table that is not in the backup."
[ "$(compose exec -T app cat /data/media/test/file.txt)" = "kept" ] || fail "The media did not come back."
compose exec -T app sh -c '[ ! -e /data/media/later ] && [ ! -e /data/media/.restore ]' ||
  fail "The restore kept media that is not in the backup."
health="$(curl -fsS "$url/api/trpc/health")"
grep -q '"status":"ok"' <<< "$health" || fail "The health answer after the restore is: $health"
compose exec -T app sh -c 'touch /data/media/test/x && rm /data/media/test/x' ||
  fail "The app cannot write to the media after the restore."
echo "ok"

step "All checks passed"
