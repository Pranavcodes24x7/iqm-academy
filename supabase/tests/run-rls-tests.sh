#!/usr/bin/env bash
# Validates schema.sql + seed.sql against a throwaway Postgres (port 5499) with a Supabase stub.
set -euo pipefail
cd "$(dirname "$0")"
PSQL="psql -h ${PGHOST:-/tmp/pg} -p ${PGPORT:-5499} -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "drop database if exists iqm_test" -c "create database iqm_test"
$PSQL -d iqm_test -f supabase-stub.sql
$PSQL -d iqm_test -f ../schema.sql
$PSQL -d iqm_test -f ../schema.sql   # idempotent re-run
$PSQL -d iqm_test -f ../seed.sql
$PSQL -d iqm_test -f ../seed.sql     # idempotent re-run
# answer key for the test learner (built by the superuser, readable by the test)
$PSQL -d iqm_test -c "create table public.answer_key as select q.assessment_id, q.id::text as qid, jsonb_agg(o->>'id') as ids from public.questions q, jsonb_array_elements(q.options) o where (o->>'correct')::boolean group by 1,2; grant select on public.answer_key to authenticated;"
$PSQL -d iqm_test -f rls-tests.sql
