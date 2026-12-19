#!/usr/bin/env bash
# Applies new SQL migrations and deploys changed edge functions to Supabase.
# Needs SUPABASE_ACCESS_TOKEN (a personal access token) and PROJECT_REF.
set -euo pipefail
: "${SUPABASE_ACCESS_TOKEN:?Add the SUPABASE_ACCESS_TOKEN secret in GitHub}"
: "${PROJECT_REF:?}"
API="https://api.supabase.com/v1/projects/$PROJECT_REF/database/query"

run_sql() {
  local body status
  body=$(jq -n --arg q "$1" '{query: $q}')
  status=$(curl -sS -o /tmp/sql-out.json -w '%{http_code}' -X POST "$API" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data "$body")
  if [ "$status" -ge 300 ]; then
    { echo "SQL failed ($status):"; cat /tmp/sql-out.json; echo; } >&2; return 1
  fi
  cat /tmp/sql-out.json
}

# 1. Migrations. A file is new when its name is not in Supabase's migration history.
applied=$(run_sql "select coalesce(json_agg(name), '[]') as names from supabase_migrations.schema_migrations" | jq -r '.[0].names[]')
skip=$(grep -v '^#' supabase/applied-outside-tracking.txt | sed '/^$/d' || true)
for f in $(ls supabase/migrations/*.sql | sort); do
  base=$(basename "$f" .sql); version=${base%%_*}; name=${base#*_}
  if grep -qxF "$name" <<<"$applied" || grep -qxF "$name" <<<"$skip"; then continue; fi
  echo "Applying $base"
  sql=$(cat "$f")
  esc_name=${name//\'/\'\'}
  run_sql "begin;
$sql
;
insert into supabase_migrations.schema_migrations (version, name) select case when exists (select 1 from supabase_migrations.schema_migrations where version = '$version') then '${version}_$esc_name' else '$version' end, '$esc_name';
commit;" > /dev/null
  echo "Applied $base"
done

# 2. Edge functions whose files changed in this push (or the ones named in FUNCTIONS).
no_jwt=" notify-activity upload-feedback-image prompt-images "
if [ -n "${FUNCTIONS:-}" ]; then
  changed=$FUNCTIONS
else
  changed=$(git diff --name-only "${BEFORE_SHA:-HEAD~1}" HEAD -- supabase/functions | cut -d/ -f3 | sort -u)
fi
# A change in _shared redeploys every function that imports it.
if grep -qx "_shared" <<<"$changed"; then
  changed=$(printf '%s\n' $changed $(grep -l "_shared/" supabase/functions/*/index.ts | cut -d/ -f3) | sort -u)
fi
for fn in $changed; do
  [ -f "supabase/functions/$fn/index.ts" ] || continue
  if [ "$fn" = "write-prompts" ]; then
    # Wait (up to 10 minutes) so a deploy never cuts off a prompt that is being written.
    for i in $(seq 1 20); do
      n=$(run_sql "select count(*)::int as n from public.prompt_runs where status = 'running'" | jq -r '.[0].n')
      [ "$n" = "0" ] && break
      echo "Waiting for $n running prompt run(s)"; sleep 30
    done
  fi
  flag=""; [[ "$no_jwt" == *" $fn "* ]] && flag="--no-verify-jwt"
  echo "Deploying $fn"
  supabase functions deploy "$fn" --project-ref "$PROJECT_REF" --use-api --yes $flag
done
echo "Done"
