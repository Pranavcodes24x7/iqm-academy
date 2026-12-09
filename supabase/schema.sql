-- =====================================================================
-- IQM Academy — database schema (Supabase / PostgreSQL 15+)
-- Run once in Supabase → SQL Editor (or `supabase db push`), then run seed.sql.
--
-- Design principles
--  * Normalised: Platform → LearningPath → Course → Module → Lesson (+ Assessment → Question)
--  * Row Level Security on every table; the browser only ever holds the anon key.
--  * Learners never receive correct answers; attempts are scored inside Postgres.
--  * Certificates are issued by the database after it re-verifies completion.
--  * Internal vs external content is separated by courses.visibility.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  id boolean primary key default true check (id),            -- single row
  allowed_email_domains text[] not null default '{iqm.com}'
);
insert into public.app_settings (id) values (true) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Identity: roles, teams, profiles
-- ---------------------------------------------------------------------
create table if not exists public.roles (
  key text primary key,
  label text not null,
  description text
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#A3A3AD',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'learner' references public.roles (key),
  team_id uuid references public.teams (id) on delete set null,
  title text,
  deactivated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists profiles_team_idx on public.profiles (team_id);

-- ---------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------
create table if not exists public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  color text not null default '#3FD5AE',
  team_id uuid references public.teams (id) on delete set null,
  position int not null default 0,
  status text not null default 'published' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  path_id uuid references public.learning_paths (id) on delete cascade,
  title text not null,
  summary text,
  description text,
  level text default 'Foundation',
  est_minutes int not null default 0 check (est_minutes >= 0),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'published')),
  visibility text not null default 'internal' check (visibility in ('internal', 'external')),
  passing_score int not null default 80 check (passing_score between 0 and 100),
  version int not null default 0,
  position int not null default 0,
  sme_review text not null default 'pending' check (sme_review in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index if not exists courses_path_idx on public.courses (path_id);

create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  summary text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists modules_course_idx on public.modules (course_id);

create table if not exists public.content_assets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('pdf', 'video', 'slides', 'image', 'doc', 'link')),
  url text,                      -- external or same-origin URL
  storage_path text,             -- object path in the private 'course-assets' bucket
  mime text,
  size bigint,
  extracted_text text,           -- used by AI quiz generation / assistant
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Course card image (uploaded or AI-generated). Added with ALTER so existing projects upgrade in place.
alter table public.courses add column if not exists cover_asset_id uuid references public.content_assets (id) on delete set null;
alter table public.courses add column if not exists cover_source text check (cover_source in ('upload', 'ai'));
alter table public.courses add column if not exists cover_url text;

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  title text not null,
  type text not null default 'text' check (type in ('text', 'video', 'pdf', 'slides', 'link')),
  body text,
  url text,
  asset_id uuid references public.content_assets (id) on delete set null,
  duration_min int not null default 0,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists lessons_module_idx on public.lessons (module_id);
create index if not exists lessons_asset_idx on public.lessons (asset_id);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  module_id uuid references public.modules (id) on delete cascade,   -- null = final assessment
  kind text not null check (kind in ('module', 'final')),
  title text not null,
  description text,
  passing_score int not null default 70 check (passing_score between 0 and 100),
  max_attempts int not null default 0 check (max_attempts >= 0),   -- 0 = unlimited
  shuffle boolean not null default false,
  created_at timestamptz not null default now(),
  check ((kind = 'module') = (module_id is not null))
);
create unique index if not exists one_quiz_per_module on public.assessments (module_id) where kind = 'module';
create unique index if not exists one_final_per_course on public.assessments (course_id) where kind = 'final';

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  position int not null default 0,
  type text not null check (type in ('single', 'multi')),
  prompt text not null,
  options jsonb not null default '[]',   -- [{id, text, correct}]
  explanation text,
  points int not null default 1 check (points > 0),
  created_at timestamptz not null default now(),
  check (jsonb_typeof(options) = 'array')
);
create index if not exists questions_assessment_idx on public.questions (assessment_id);

create table if not exists public.content_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  version int not null,
  note text,
  snapshot jsonb,                        -- immutable copy of the course tree at publish time
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (course_id, version)
);

-- ---------------------------------------------------------------------
-- Learning activity
-- ---------------------------------------------------------------------
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('user', 'team', 'all')),
  target_id uuid,                        -- profile id or team id; null when 'all'
  item_type text not null check (item_type in ('course', 'path')),
  item_id uuid not null,                 -- course id or learning path id
  due_date date,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((target_type = 'all') = (target_id is null))
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  started_at timestamptz not null default now(),
  last_lesson_id uuid references public.lessons (id) on delete set null,
  last_activity_at timestamptz,
  completed_at timestamptz,
  unique (user_id, course_id)
);

create table if not exists public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);
create index if not exists progress_user_course_idx on public.progress (user_id, course_id);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null default '{}',
  score int not null check (score between 0 and 100),
  passed boolean not null,
  results jsonb,
  created_at timestamptz not null default now()
);
create index if not exists attempts_user_idx on public.attempts (user_id, assessment_id);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  credential_code text not null unique,
  issued_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- ---------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies can read profiles without recursion)
-- ---------------------------------------------------------------------
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and not deactivated
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.app_role() = 'admin', false) $$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.app_role() in ('admin', 'editor'), false) $$;
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$ select public.app_role() is not null $$;

-- Learners may see published, internal courses only.
create or replace function public.course_visible(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() or (public.is_active_user() and exists (
    select 1 from public.courses c where c.id = p_course and c.status = 'published' and c.visibility = 'internal'))
$$;

create or replace function public.modules_complete(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
      select 1 from public.lessons l join public.modules m on m.id = l.module_id
      where m.course_id = p_course
        and not exists (select 1 from public.progress p where p.user_id = p_user and p.lesson_id = l.id))
    and not exists (
      select 1 from public.assessments a where a.course_id = p_course and a.kind = 'module'
        and not exists (select 1 from public.attempts t where t.assessment_id = a.id and t.user_id = p_user and t.passed))
$$;

create or replace function public.course_complete(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.modules_complete(p_user, p_course) and not exists (
    select 1 from public.assessments a where a.course_id = p_course and a.kind = 'final'
      and not exists (select 1 from public.attempts t where t.assessment_id = a.id and t.user_id = p_user and t.passed))
$$;

-- ---------------------------------------------------------------------
-- New users: create profile, enforce company email domain
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_domains text[];
begin
  select allowed_email_domains into v_domains from public.app_settings where id;
  if v_domains is not null and cardinality(v_domains) > 0
     and not (lower(split_part(new.email, '@', 2)) = any (select lower(d) from unnest(v_domains) d)) then
    raise exception 'Only company email addresses can join IQM Academy';
  end if;
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Only admins may change role / team / active status (and never their own role).
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- SQL editor / service role (e.g. promoting the first admin)
  if (new.role, new.team_id, new.deactivated, new.email) is distinct from (old.role, old.team_id, old.deactivated, old.email) then
    if not public.is_admin() then raise exception 'Only administrators can change roles, teams or account status'; end if;
    if new.id = auth.uid() and (new.role <> old.role or new.deactivated) then raise exception 'You cannot change your own role or deactivate yourself'; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile_update();


-- Only administrators can publish (editors submit for review).
create or replace function public.guard_course_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- SQL editor / service role (trusted server context)
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') and not public.is_admin() then
    raise exception 'Only administrators can publish courses';
  end if;
  return new;
end $$;
drop trigger if exists courses_publish_guard on public.courses;
create trigger courses_publish_guard before insert or update on public.courses for each row execute function public.guard_course_publish();

-- ---------------------------------------------------------------------
-- RPC: questions for learners (correct flags stripped)
-- ---------------------------------------------------------------------
create or replace function public.get_assessment_questions(p_assessment_id uuid)
returns table (id uuid, assessment_id uuid, "position" int, type text, prompt text, points int, options jsonb)
language sql stable security definer set search_path = public as $$
  select q.id, q.assessment_id, q.position, q.type, q.prompt, q.points,
         (select coalesce(jsonb_agg(jsonb_build_object('id', o ->> 'id', 'text', o ->> 'text') order by ord), '[]'::jsonb)
            from jsonb_array_elements(q.options) with ordinality as t(o, ord))
  from public.questions q join public.assessments a on a.id = q.assessment_id
  where q.assessment_id = p_assessment_id and public.course_visible(a.course_id)
  order by q.position
$$;

-- ---------------------------------------------------------------------
-- RPC: submit + score an attempt (mirrors js/core/scoring.js)
--   single: exactly one chosen option and it is correct
--   multi : chosen set == correct set (all-or-nothing)
-- ---------------------------------------------------------------------
create or replace function public.submit_attempt(p_assessment_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_a public.assessments;
  v_q record;
  v_used int;
  v_total int := 0; v_earned int := 0; v_pts int;
  v_chosen text[]; v_correct text[]; v_ok boolean;
  v_results jsonb := '[]'::jsonb;
  v_score int; v_row public.attempts;
begin
  if v_uid is null or not public.is_active_user() then raise exception 'Not signed in'; end if;
  select * into v_a from public.assessments where id = p_assessment_id;
  if not found or not public.course_visible(v_a.course_id) then raise exception 'Assessment not available'; end if;
  if v_a.kind = 'final' and not public.modules_complete(v_uid, v_a.course_id) then
    raise exception 'Complete every module before the final assessment';
  end if;
  select count(*) into v_used from public.attempts where assessment_id = p_assessment_id and user_id = v_uid;
  if v_a.max_attempts > 0 and v_used >= v_a.max_attempts then raise exception 'No attempts remaining for this assessment'; end if;

  for v_q in select * from public.questions where assessment_id = p_assessment_id order by position loop
    v_pts := greatest(coalesce(v_q.points, 1), 1);
    v_total := v_total + v_pts;
    select coalesce(array_agg(distinct x order by x), '{}') into v_chosen
      from jsonb_array_elements_text(case when jsonb_typeof(p_answers -> (v_q.id::text)) = 'array' then p_answers -> (v_q.id::text) else '[]'::jsonb end) as t(x);
    select coalesce(array_agg(o ->> 'id' order by o ->> 'id'), '{}') into v_correct
      from jsonb_array_elements(v_q.options) as t(o) where coalesce((o ->> 'correct')::boolean, false);
    if v_q.type = 'single' then v_ok := cardinality(v_chosen) = 1 and v_chosen[1] = any (v_correct);
    else v_ok := v_chosen = v_correct; end if;
    if v_ok then v_earned := v_earned + v_pts; end if;
    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'question_id', v_q.id, 'correct', v_ok, 'chosen', to_jsonb(v_chosen),
      'correct_option_ids', to_jsonb(v_correct), 'explanation', coalesce(v_q.explanation, '')));
  end loop;

  v_score := case when v_total > 0 then round(v_earned * 100.0 / v_total) else 0 end;
  insert into public.attempts (assessment_id, user_id, answers, score, passed, results)
  values (p_assessment_id, v_uid, coalesce(p_answers, '{}'), v_score, v_score >= v_a.passing_score, v_results)
  returning * into v_row;

  return jsonb_build_object('attempt', to_jsonb(v_row), 'score', v_score, 'passed', v_row.passed, 'results', v_results);
end $$;

-- ---------------------------------------------------------------------
-- RPC: issue a certificate after re-verifying completion
-- ---------------------------------------------------------------------
create or replace function public.issue_certificate(p_course_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_cert public.certificates;
begin
  if v_uid is null or not public.is_active_user() then raise exception 'Not signed in'; end if;
  if not public.course_visible(p_course_id) then raise exception 'Course not available'; end if;
  select * into v_cert from public.certificates where user_id = v_uid and course_id = p_course_id;
  if found then return to_jsonb(v_cert); end if;
  if not public.course_complete(v_uid, p_course_id) then raise exception 'Course is not complete yet'; end if;
  insert into public.certificates (user_id, course_id, credential_code)
  values (v_uid, p_course_id, 'IQM-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)))
  returning * into v_cert;
  update public.enrollments set completed_at = v_cert.issued_at where user_id = v_uid and course_id = p_course_id;
  return to_jsonb(v_cert);
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['app_settings','roles','teams','profiles','learning_paths','courses','modules','content_assets','lessons','assessments','questions','content_versions','assignments','enrollments','progress','attempts','certificates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Drop existing policies so this file can be re-run safely.
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- settings / roles / teams
create policy settings_admin on public.app_settings for all using (public.is_admin()) with check (public.is_admin());
create policy roles_read on public.roles for select using (public.is_active_user());
create policy teams_read on public.teams for select using (public.is_active_user());
create policy teams_admin on public.teams for all using (public.is_admin()) with check (public.is_admin());

-- profiles: see yourself; staff see everyone; only admins edit (trigger guards columns)
create policy profiles_read on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_admin_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- content: staff manage; learners read published internal content
create policy paths_read on public.learning_paths for select using (public.is_active_user());
create policy paths_staff on public.learning_paths for all using (public.is_staff()) with check (public.is_staff());

create policy courses_read on public.courses for select using (public.course_visible(id));
create policy courses_staff_insert on public.courses for insert with check (public.is_staff());
create policy courses_staff_update on public.courses for update using (public.is_staff()) with check (public.is_staff());
create policy courses_admin_delete on public.courses for delete using (public.is_admin());

create policy modules_read on public.modules for select using (public.course_visible(course_id));
create policy modules_staff on public.modules for all using (public.is_staff()) with check (public.is_staff());

create policy lessons_read on public.lessons for select using (exists (select 1 from public.modules m where m.id = module_id and public.course_visible(m.course_id)));
create policy lessons_staff on public.lessons for all using (public.is_staff()) with check (public.is_staff());

create policy assets_read on public.content_assets for select using (public.is_staff() or exists (
  select 1 from public.lessons l join public.modules m on m.id = l.module_id where l.asset_id = content_assets.id and public.course_visible(m.course_id))
  or exists (select 1 from public.courses c where c.cover_asset_id = content_assets.id and public.course_visible(c.id)));
create policy assets_staff on public.content_assets for all using (public.is_staff()) with check (public.is_staff());

create policy assessments_read on public.assessments for select using (public.course_visible(course_id));
create policy assessments_staff on public.assessments for all using (public.is_staff()) with check (public.is_staff());

-- questions (with answers) are staff-only; learners use get_assessment_questions()
create policy questions_staff on public.questions for all using (public.is_staff()) with check (public.is_staff());

create policy versions_staff_read on public.content_versions for select using (public.is_staff());
create policy versions_admin_insert on public.content_versions for insert with check (public.is_admin());

-- assignments: admins manage; learners see the ones that apply to them
create policy assignments_read on public.assignments for select using (
  public.is_staff() or (public.is_active_user() and (target_type = 'all' or (target_type = 'user' and target_id = auth.uid())
    or (target_type = 'team' and target_id = (select team_id from public.profiles where id = auth.uid())))));
create policy assignments_admin on public.assignments for all using (public.is_admin()) with check (public.is_admin());

-- learner activity: own rows; admins/editors read everything for reporting
create policy enrollments_read on public.enrollments for select using (user_id = auth.uid() or public.is_staff());
create policy enrollments_own_insert on public.enrollments for insert with check (user_id = auth.uid() and public.course_visible(course_id));
create policy enrollments_own_update on public.enrollments for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy enrollments_admin_delete on public.enrollments for delete using (public.is_admin());

create policy progress_read on public.progress for select using (user_id = auth.uid() or public.is_staff());
create policy progress_own_insert on public.progress for insert with check (
  user_id = auth.uid() and exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id
    where l.id = lesson_id and m.course_id = progress.course_id and public.course_visible(m.course_id)));
create policy progress_staff_delete on public.progress for delete using (public.is_staff());

-- attempts are only written by submit_attempt(); certificates only by issue_certificate()
create policy attempts_read on public.attempts for select using (user_id = auth.uid() or public.is_staff());
create policy attempts_staff_delete on public.attempts for delete using (public.is_staff());
create policy certificates_read on public.certificates for select using (user_id = auth.uid() or public.is_admin());
create policy certificates_admin_delete on public.certificates for delete using (public.is_admin());

-- Function privileges
revoke all on function public.submit_attempt(uuid, jsonb) from public;
revoke all on function public.issue_certificate(uuid) from public;
revoke all on function public.get_assessment_questions(uuid) from public;
grant execute on function public.submit_attempt(uuid, jsonb), public.issue_certificate(uuid), public.get_assessment_questions(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: private bucket for uploaded course files
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('course-assets', 'course-assets', false, 209715200)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "course assets read" on storage.objects;
drop policy if exists "course assets staff write" on storage.objects;
drop policy if exists "course assets staff update" on storage.objects;
drop policy if exists "course assets staff delete" on storage.objects;
create policy "course assets read" on storage.objects for select to authenticated using (
  bucket_id = 'course-assets' and (public.is_staff() or exists (
    select 1 from public.content_assets a join public.lessons l on l.asset_id = a.id join public.modules m on m.id = l.module_id
    where a.storage_path = storage.objects.name and public.course_visible(m.course_id))
    or exists (select 1 from public.content_assets a join public.courses c on c.cover_asset_id = a.id
    where a.storage_path = storage.objects.name and public.course_visible(c.id))));
create policy "course assets staff write" on storage.objects for insert to authenticated with check (bucket_id = 'course-assets' and public.is_staff());
create policy "course assets staff update" on storage.objects for update to authenticated using (bucket_id = 'course-assets' and public.is_staff());
create policy "course assets staff delete" on storage.objects for delete to authenticated using (bucket_id = 'course-assets' and public.is_staff());

-- ---------------------------------------------------------------------
-- API grants. Newer Supabase projects no longer grant table access to the API roles by default.
-- RLS above still decides which rows each signed-in user can see or change.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.app_role(), public.is_admin(), public.is_staff(), public.is_active_user(), public.course_visible(uuid) to authenticated;
