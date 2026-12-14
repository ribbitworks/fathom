#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Backs up Fathom's database, decrypts and restores backups, and tests that they restore, as Backing
# Up Fathom sets out. Stands alone, since a server holds none of Fathom's other scripts.
# Usage: backup.sh run | copy | decrypt [backup] | restore | test

set -euo pipefail
export LC_ALL=C
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")"
script="$PWD/$(basename "${BASH_SOURCE[0]}")"

partial=""
container=""
fetched=""

# The commands the database's container runs. Each reads its password there, so none is on the host's
# command line. Single quotes keep their variables for that shell.
# shellcheck disable=SC2016
dump_command='
  PGPASSWORD="$(cat /run/secrets/fathom_migrator_password)"
  export PGPASSWORD
  exec pg_dump --no-password --username fathom_migrator --dbname fathom --format custom \
    --schema fathom --schema fathom_migrations "$@"'

# The empty schemas are dropped first, as their default privileges would otherwise give the
# application's role rights on the restored tables that the backup's own grants withhold. A schema
# that holds tables can't be dropped, so this never replaces data.
# shellcheck disable=SC2016
load_command='
  PGPASSWORD="$(cat /run/secrets/fathom_migrator_password)"
  export PGPASSWORD
  psql --no-psqlrc --quiet --no-password --username fathom_migrator --dbname fathom \
    --set ON_ERROR_STOP=1 --set VERBOSITY=terse \
    --command "SET client_min_messages = warning" \
    --command "DROP SCHEMA IF EXISTS fathom, fathom_migrations" </dev/null || {
    echo "error: Restore only onto a new installation, before Fathom has started on it" >&2
    exit 1
  }
  exec pg_restore --no-password --username fathom_migrator --dbname fathom --no-owner \
    --exit-on-error --single-transaction'

# shellcheck disable=SC2016
pgbackrest_backup_command='
  PGPASSWORD="$(cat /run/secrets/postgres_superuser_password)"
  export PGPASSWORD
  exec /opt/pgbackrest/run --stanza=fathom --type="$1" backup'

# The throwaway database's passwords, made inside it and gone with it.
# shellcheck disable=SC2016
throwaway_command='
  for name in postgres_superuser_password fathom_migrator_password fathom_app_password; do
    head -c 32 /dev/urandom | od -An -tx1 | tr -d " \n" >"/run/secrets/$name"
  done
  exec docker-entrypoint.sh postgres'

# Without hot_standby, it takes no connection until every change has been replayed.
# shellcheck disable=SC2016
throwaway_pgbackrest_command='
  set -e
  mkdir -p "$PGDATA"
  chmod 700 "$PGDATA"
  /opt/pgbackrest/run --stanza=fathom restore
  printf "local all all trust\n" >/tmp/pg_hba.conf
  exec postgres -c hba_file=/tmp/pg_hba.conf -c archive_mode=off -c hot_standby=off'

info() { printf '==> %s\n' "$*"; }
fail() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

cleanup() {
  if [ -n "$partial" ]; then rm -f "$partial"; fi
  if [ -n "$container" ]; then docker rm --force --volumes "$container" >/dev/null 2>&1 || true; fi
  if [ -n "$fetched" ]; then rm -rf "$fetched"; fi
}

load_settings() {
  [ -f backup.env ] || fail "$PWD/backup.env is missing; copy it from the release's deploy/backup.env.example"
  set -a
  # shellcheck source=/dev/null
  source ./backup.env
  set +a
  method="${FATHOM_BACKUP_METHOD:-}"
  case "$method" in
    age | gpg | pgbackrest) : "${FATHOM_BACKUP_REMOTE:?must be set in backup.env}" ;;
    restic) : "${RESTIC_REPOSITORY:?must be set in backup.env}" ;;
    *) fail "FATHOM_BACKUP_METHOD must be age, gpg, restic or pgbackrest" ;;
  esac
}

dump() {
  docker compose exec -T postgres sh -c "$dump_command" sh "$@" </dev/null
}

encrypt() {
  local key="${FATHOM_BACKUP_PUBLIC_KEY:?must be set in backup.env}"
  case "$method" in
    age) age --encrypt --recipients-file "$key" ;;
    gpg) gpg --batch --encrypt --compress-algo none --recipient-file "$key" ;;
  esac
}

keep_newest() {
  local folder="$1" keep="$2" index
  local files=("$folder"/fathom-*)
  for ((index = 0; index < ${#files[@]} - keep; index++)); do
    rm -f -- "${files[index]}"
  done
}

back_up_to_files() {
  local folder="${FATHOM_BACKUP_DIR:?must be set in backup.env}" name weekly
  local keep_daily="${FATHOM_BACKUP_KEEP_DAILY:-14}" keep_weekly="${FATHOM_BACKUP_KEEP_WEEKLY:-8}"
  mkdir -p "$folder/daily" "$folder/weekly"
  name="fathom-$(date -u +%Y%m%dT%H%M%SZ).dump.$method"
  weekly="$folder/weekly/fathom-$(date -u +%G-W%V).dump.$method"

  # Named as a backup only once the dump and its encryption have both succeeded.
  partial="$(mktemp "$folder/partial.XXXXXX")"
  dump | encrypt >"$partial"
  mv "$partial" "$folder/daily/$name"
  partial=""
  [ -e "$weekly" ] || ln "$folder/daily/$name" "$weekly"

  keep_newest "$folder/daily" "$keep_daily"
  keep_newest "$folder/weekly" "$keep_weekly"
  info "Backed up Fathom to $folder/daily/$name"
  # A name already there is left alone, such as this week's, made before the host was rebuilt.
  rclone copy --ignore-existing --include 'fathom-*' "$folder/daily" "$FATHOM_BACKUP_REMOTE/daily"
  rclone copy --ignore-existing --include 'fathom-*' "$folder/weekly" "$FATHOM_BACKUP_REMOTE/weekly"
  info "Copied it to $FATHOM_BACKUP_REMOTE"
}

# Restic runs the dump itself, so a dump that fails makes no snapshot. It isn't compressed, so restic
# can store only what changed.
back_up_to_restic() {
  restic backup --host fathom --stdin-filename fathom.dump --stdin-from-command -- \
    bash "$script" dump --compress=none
  restic forget --host fathom --keep-daily "${FATHOM_BACKUP_KEEP_DAILY:-14}" \
    --keep-weekly "${FATHOM_BACKUP_KEEP_WEEKLY:-8}" --prune
  info "Backed up Fathom to $RESTIC_REPOSITORY"
}

back_up_to_pgbackrest() {
  local type=diff sunday=7
  if [ "$(date -u +%u)" = "$sunday" ]; then type=full; fi
  docker compose exec -T postgres sh -c "$pgbackrest_backup_command" sh "$type" </dev/null
  copy_pgbackrest
  info "Backed up Fathom, and copied the repository to $FATHOM_BACKUP_REMOTE/pgbackrest"
}

# What a copy replaces or removes is moved aside, to a folder of its own, so a host with a new or empty
# repository can't destroy the storage's backups, or the file holding their key.
copy_pgbackrest() {
  rclone sync --backup-dir "$FATHOM_BACKUP_REMOTE/pgbackrest-removed/$(date -u +%Y%m%dT%H%M%SZ)" pgbackrest/repo \
    "$FATHOM_BACKUP_REMOTE/pgbackrest"
}

newest_backup() {
  local newest
  newest="$(rclone lsf --files-only --include "fathom-*.dump.$method" "$FATHOM_BACKUP_REMOTE/daily" | sort | tail -n 1)"
  [ -n "$newest" ] || fail "$FATHOM_BACKUP_REMOTE/daily holds no backup"
  printf 'daily/%s\n' "$newest"
}

decrypt() {
  local backup="${1:-}"
  [ ! -t 1 ] || fail "Pipe this into 'backup.sh restore'; a decrypted backup is never shown or saved"
  if [ "$method" != restic ] && [ -z "$backup" ]; then backup="$(newest_backup)"; fi
  case "$method" in
    age)
      rclone cat "$FATHOM_BACKUP_REMOTE/$backup" |
        age --decrypt --identity "${FATHOM_BACKUP_PRIVATE_KEY:?must be set in backup.env}"
      ;;
    gpg) rclone cat "$FATHOM_BACKUP_REMOTE/$backup" | gpg --batch --quiet --decrypt ;;
    restic) restic dump --host fathom "${backup:-latest}" /fathom.dump ;;
    pgbackrest) fail "Restore a pgBackRest backup with pgBackRest itself" ;;
  esac
}

# Reads a decrypted backup, and loads it through the command given, which runs a command in the
# database's container.
load() { "$@" sh -c "$load_command"; }

# Prints the day the newest backup was made, such as 20261202.
newest_day() {
  local newest
  case "$method" in
    age | gpg)
      newest="$(newest_backup)"
      newest="${newest#daily/fathom-}"
      printf '%s\n' "${newest%%T*}"
      ;;
    restic)
      restic snapshots --host fathom --latest 1 --json |
        sed -n 's/.*"time":"\([0-9]*\)-\([0-9]*\)-\([0-9]*\)T.*/\1\2\3/p'
      ;;
    pgbackrest)
      docker exec "$container" /opt/pgbackrest/run --stanza=fathom info |
        sed -n 's/.* backup: .*\([0-9]\{8\}\)-[0-9]*[FDI]$/\1/p' | tail -n 1
      ;;
  esac
}

# Prints the day this many days from today, such as -2 for two days ago.
day_from_today() { date -u -d "$1 days" +%Y%m%d 2>/dev/null || date -u -v "${1}d" +%Y%m%d; }

# Starts an empty database, or for pgBackRest one restored from its repository, in memory alone and
# without a network, and waits until it answers.
start_throwaway_database() {
  local image="${FATHOM_POSTGRES_IMAGE:?must be set in backup.env}" tries=0 most_tries=1800
  local options=(
    --detach --name "fathom-restore-test-$$" --network none --platform linux/amd64
    --cap-drop ALL --security-opt no-new-privileges
    --tmpfs "/var/lib/postgresql:uid=70,gid=70,mode=700" --tmpfs "/run/secrets:uid=70,gid=70,mode=700"
    --env POSTGRES_DB=fathom --env POSTGRES_PASSWORD_FILE=/run/secrets/postgres_superuser_password
    --entrypoint sh
  )
  container="fathom-restore-test-$$"
  if [ "$method" = pgbackrest ]; then
    # The copy off the host is what a restore would use. The database's user must be able to read it.
    fetched="$(mktemp -d "$PWD/pgbackrest/fetched.XXXXXX")"
    rclone copy "$FATHOM_BACKUP_REMOTE/pgbackrest" "$fetched"
    chmod -R a+rX "$fetched"
    docker run "${options[@]}" --volume "$PWD/pgbackrest/tools:/opt/pgbackrest:ro" \
      --volume "$PWD/pgbackrest/pgbackrest.conf:/etc/pgbackrest/pgbackrest.conf:ro" \
      --volume "$fetched:/var/lib/pgbackrest:ro" \
      "$image" -c "$throwaway_pgbackrest_command" >/dev/null
  else
    docker run "${options[@]}" "$image" -c "$throwaway_command" >/dev/null
  fi
  # Asked as the application's role: over the network its connection ends at the password request,
  # which leaves nothing in the log, where the superuser's is refused with a logged error. A
  # pgBackRest restore takes connections only on its socket, which trusts the role and logs nothing,
  # though the restore still logs each check made while it replays the archived changes.
  local ready=(pg_isready --quiet --username fathom_app --dbname fathom)
  if [ "$method" != pgbackrest ]; then ready+=(--host 127.0.0.1); fi
  until docker exec "$container" "${ready[@]}"; do
    tries=$((tries + 1))
    if [ "$tries" -ge "$most_tries" ] ||
      [ "$(docker inspect --format '{{.State.Running}}' "$container")" != true ]; then
      docker logs --tail 20 "$container" >&2
      fail "The throwaway database did not start"
    fi
    sleep 1
  done
}

# Prints each of Fathom's tables with its number of rows, such as users|9.
count_rows() {
  docker exec --interactive "$container" psql --no-psqlrc --quiet --tuples-only --no-align \
    --set ON_ERROR_STOP=1 --username fathom_migrator --dbname fathom <<'SQL'
SELECT format('SELECT %L, count(*) FROM fathom.%I', tablename, tablename)
FROM pg_tables WHERE schemaname = 'fathom' ORDER BY tablename
\gexec
SQL
}

rows_of() { sed -n "s/^$1|//p"; }

# The two histories can only be added to, so a later backup never holds fewer of their rows.
check_rows() {
  local counts="$1" earlier_counts="$2" table now earlier
  for table in users access_history; do
    now="$(rows_of "$table" <<<"$counts")"
    [ "${now:-0}" -gt 0 ] || fail "The restored backup has no rows in $table"
  done
  for table in access_history change_sets; do
    now="$(rows_of "$table" <<<"$counts")"
    earlier="$(rows_of "$table" <<<"$earlier_counts")"
    [ "${now:-0}" -ge "${earlier:-0}" ] ||
      fail "The restored backup has ${now:-0} rows in $table, fewer than the ${earlier:-0} of the last test"
  done
}

test_restore() {
  local day counts earlier_counts="" record=restore-test.counts most_days="${FATHOM_BACKUP_MOST_DAYS:-2}"
  start_throwaway_database
  day="$(newest_day)"
  [ "${day:-0}" -ge "$(day_from_today "-$most_days")" ] ||
    fail "The newest backup is from ${day:-an unknown day}, more than $most_days days ago"
  # It would stay the newest, and hide every later backup that fails.
  [ "$day" -le "$(day_from_today +1)" ] || fail "The newest backup is dated $day, in the future"
  if [ "$method" != pgbackrest ]; then decrypt | load docker exec --interactive "$container"; fi
  counts="$(count_rows)"
  if [ -f "$record" ]; then earlier_counts="$(cat "$record")"; fi
  check_rows "$counts" "$earlier_counts"
  printf '%s\n' "$counts" | tee "$record"
  info "The restore test passed: the backup from $day loads, with the rows above"
}

main() {
  local action="${1:-}"
  [ "$#" -eq 0 ] || shift
  trap cleanup EXIT
  case "$action" in
    run)
      load_settings
      case "$method" in
        age | gpg) back_up_to_files ;;
        restic) back_up_to_restic ;;
        pgbackrest) back_up_to_pgbackrest ;;
      esac
      ;;
    copy)
      load_settings
      [ "$method" = pgbackrest ] || fail "Only pgBackRest copies between backups"
      copy_pgbackrest
      ;;
    dump) dump "$@" ;;
    decrypt)
      load_settings
      decrypt "$@"
      ;;
    restore)
      load docker compose exec -T postgres
      info "Restored the backup"
      ;;
    test)
      load_settings
      test_restore
      ;;
    *) fail "Usage: backup.sh run | copy | decrypt [backup] | restore | test" ;;
  esac
}

main "$@"
