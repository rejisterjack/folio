#!/bin/bash
# Verify the committed tree, never the developer's .env or an existing server.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd -P)
exec env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" \
  PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-}" \
  PLAYWRIGHT_PORT="${PLAYWRIGHT_PORT:-}" VERIFY_DB_PORT="${VERIFY_DB_PORT:-}" \
  /bin/bash -s -- "$root" "$@" <<'VERIFY'
set -euo pipefail
umask 077
root=$1
shift
mode=${1:-quick}
out=$(mktemp -d "${TMPDIR%/}/folio-verify-XXXXXXXX")
out=$(cd "$out" && pwd -P)
work=$out/source
log=$out/verify.log
commit=unknown
current=
steps=
start=0
echo "Verification log: $log"

record() {
  local code=$1
  steps+="${steps:+,}{\"name\":\"$current\",\"seconds\":$((SECONDS-start)),\"exit_code\":$code}"
  current=
}
finish() {
  local code=$?
  trap - EXIT INT TERM HUP
  set +e
  if [[ -n $current ]]; then record "$code"; fi
  cd "$out" || exit 1
  if [[ -s $out/container ]]; then
    docker rm -f "$(cat "$out/container")" >>"$log" 2>&1 || code=1
  fi
  rm -rf "$work" || code=1
  printf '{"mode":"%s","commit":"%s","exit_code":%s,"steps":[%s]}\n' \
    "$mode" "$commit" "$code" "$steps" > "$out/result.json" || exit 1
  if (( code != 0 )); then tail -n 25 "$log" >&2; fi
  echo "Result: $out/result.json"
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

step() {
  current=$1
  shift
  start=$SECONDS
  echo "[$current]" | tee -a "$log"
  "$@" >>"$log" 2>&1 </dev/null
  record 0
}

prepare() {
  for tool in git tar node npm docker; do
    command -v "$tool" || { echo "Missing prerequisite: $tool"; return 1; }
  done
  node -e 'if (+process.versions.node.split(".")[0] < 24) throw Error("Use Node 24 or newer")'
  docker image inspect postgres:16 >/dev/null || { echo "Install the Docker image postgres:16 first"; return 1; }
  commit=$(git -C "$root" rev-parse --verify HEAD)
  echo "Testing $commit"
  mkdir "$work"
  git -C "$root" archive "$commit" | tar -xf - -C "$work"
  cd "$work"
  # Even tracked environment files must not configure this test run.
  rm -f .env .env.local .env.test .env.test.local .env.production .env.production.local
  export CI=true NEXT_TELEMETRY_DISABLED=1 NPM_CONFIG_USERCONFIG=/dev/null
  export npm_config_fetch_retries=1 npm_config_fetch_timeout=30000
  if [[ -z $PLAYWRIGHT_PORT ]]; then unset PLAYWRIGHT_PORT; fi
  if [[ -z $PLAYWRIGHT_BROWSERS_PATH ]]; then unset PLAYWRIGHT_BROWSERS_PATH; fi
  if [[ -n $VERIFY_DB_PORT && ! $VERIFY_DB_PORT =~ ^[0-9]{1,5}$ ]]; then
    echo "VERIFY_DB_PORT must be a numeric port"; return 1
  fi
}

compare_contract() {
  git -C "$root" show "$commit:$1" | cmp - "$1"
}

database() {
  local password port id
  password=$(node -p 'crypto.randomUUID()')
  docker run --detach --rm --pull=never --cidfile "$out/container" \
    --publish "127.0.0.1:$VERIFY_DB_PORT:5432" --env POSTGRES_DB=folio \
    --env POSTGRES_USER=folio --env POSTGRES_PASSWORD="$password" postgres:16
  id=$(cat "$out/container")
  port=$(docker port "$id" 5432/tcp)
  [[ $port =~ ^127\.0\.0\.1:[0-9]+$ ]] || { echo "Unexpected Docker binding"; return 1; }
  export DATABASE_URL="postgresql://folio:$password@$port/folio"
  export DIRECT_URL="$DATABASE_URL"
  AUTH_SECRET=$(node -p 'crypto.randomUUID()')
  export AUTH_SECRET FOLIO_TEST_DATABASE_URL="$DATABASE_URL" FOLIO_TEST_CONTAINER="$id"
  for ((i=0; i<60; i++)); do
    if docker exec "$id" pg_isready -h 127.0.0.1 -U folio -d folio; then return 0; fi
    sleep 1
  done
  echo "PostgreSQL startup timed out"; return 1
}

case "$mode" in
  quick|full|release|performance|all) ;;
  *) mode=invalid; echo "Use quick, full, release, performance or all" >"$log"; exit 64 ;;
esac
if (( $# > 1 )); then echo "Expected a single mode" >"$log"; exit 64; fi
step prerequisites prepare
step database database
step install npm ci --prefer-offline --no-fund --no-audit
step contract compare_contract src/prisma/contract.json
step declarations compare_contract src/prisma/contract.d.ts
step migrate node_modules/.bin/prisma db migrate --yes
step schema node_modules/.bin/prisma db verify --strict
if [[ $mode != performance ]]; then
  step lint npm run lint
  step types npm run typecheck
  step tests npm test
fi
if [[ $mode != quick ]]; then
  step sdk npm run sdk:build
  step build npm run build
  if [[ $mode != performance ]]; then step release-tests npm run test:release; fi
fi
if [[ $mode == all || $mode == release ]]; then
  step audit npm audit
  step metadata node scripts/check-release.mjs
  step package npm pack --workspace @rejisterjack/folio --ignore-scripts --dry-run --json
fi
if [[ $mode == all || $mode == performance ]]; then
  step performance npm run test:integration
fi
VERIFY
