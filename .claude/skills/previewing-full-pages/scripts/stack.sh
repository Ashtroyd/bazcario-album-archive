#!/usr/bin/env bash
# A private copy of the archive's backend with made-up data. Needs a local
# Postgres: preinstalled in the cloud container, where this must run as root. On
# a Mac, first run: brew install postgresql@17 postgrest
#   stack.sh up      database + API on http://127.0.0.1:54321
#   stack.sh reset   load the sample data again from scratch
#   stack.sh down    stop everything and drop the preview database
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../../.." && pwd)
work=/tmp/archive-preview
name=archive_preview

if [ "$(uname)" = Darwin ]; then
  # Its own data folder and port, so any other Postgres on the Mac is left alone.
  bin=$(brew --prefix postgresql@17)/bin
  postgrest=$(brew --prefix postgrest)/bin/postgrest
  export LC_ALL=en_US.UTF-8
  sql() { "$bin/psql" -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 54329 -U postgres "$@"; }
  start_db() {
    [ -s "$work/db/PG_VERSION" ] || "$bin/initdb" -D "$work/db" -U postgres --auth=trust -E UTF8 >/dev/null
    "$bin/pg_ctl" -D "$work/db" status >/dev/null ||
      "$bin/pg_ctl" -D "$work/db" -w -l "$work/db.log" -o "-p 54329 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
  }
  drop_db() { "$bin/pg_ctl" -D "$work/db" -m fast stop >/dev/null || true; rm -rf "$work/db"; }
else
  pg=$(ls /usr/lib/postgresql | tail -1)
  postgrest=$work/postgrest
  sql() { runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -p 54329 "$@"; }
  start_db() {
    if [ ! -x "$postgrest" ]; then
      curl -fsSL https://github.com/PostgREST/postgrest/releases/download/v13.0.7/postgrest-v13.0.7-linux-static-x86-64.tar.xz | tar xJ -C "$work"
    fi
    if ! pg_lsclusters -h | awk '{print $2}' | grep -qx "$name"; then pg_createcluster "$pg" "$name" -p 54329 >/dev/null; fi
    pg_ctlcluster "$pg" "$name" start 2>/dev/null || true
    until runuser -u postgres -- pg_isready -q -p 54329; do sleep 0.3; done
  }
  drop_db() { pg_dropcluster --stop "$pg" "$name"; }
fi

load() {
  sql -c 'drop database if exists archive with (force)' -c 'create database archive' 2>/dev/null
  sql -d archive -f - < "$here/stubs.sql" >/dev/null
  # Extensions that only exist on Supabase are stubbed above.
  for f in "$repo"/supabase/migrations/*.sql; do
    if ! grep -viE '^create extension' "$f" | sql -d archive -f - >/dev/null 2>"$work/migrate.log"; then
      echo "Failed on $(basename "$f")"; tail -5 "$work/migrate.log"; exit 1
    fi
  done
  node "$here/seed.mjs" | sql -d archive -f - >/dev/null
}

stop() {
  for p in gateway postgrest; do
    if [ -s "$work/$p.pid" ]; then kill "$(cat "$work/$p.pid")" 2>/dev/null || true; : > "$work/$p.pid"; fi
  done
}

case "${1:-up}" in
  up)
    mkdir -p "$work"
    start_db
    stop
    load
    : > "$work/jwks.json"
    JWKS_FILE="$work/jwks.json" nohup node "$here/gateway.mjs" > "$work/gateway.log" 2>&1 &
    echo $! > "$work/gateway.pid"
    until [ -s "$work/jwks.json" ]; do sleep 0.1; done
    PGRST_DB_URI="postgres://authenticator:preview@127.0.0.1:54329/archive" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
      PGRST_JWT_SECRET="@$work/jwks.json" PGRST_SERVER_PORT=54322 PGRST_SERVER_HOST=127.0.0.1 \
      nohup "$postgrest" > "$work/postgrest.log" 2>&1 &
    echo $! > "$work/postgrest.pid"
    for _ in $(seq 40); do curl -sf -o /dev/null http://127.0.0.1:54321/rest/v1/ && break; sleep 0.25; done
    echo "Ready. Sign in as sam@example.test with any password." ;;
  reset)
    load
    # PostgREST read the table list while the database was half loaded.
    kill -USR1 "$(cat "$work/postgrest.pid")"; sleep 1
    echo "Sample data reloaded." ;;
  down)
    stop
    drop_db
    echo "Stopped. ($work keeps the downloaded API server for next time.)" ;;
  *) echo "usage: stack.sh up|reset|down"; exit 2 ;;
esac
