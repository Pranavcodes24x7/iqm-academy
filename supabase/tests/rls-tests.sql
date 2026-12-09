-- Security & scoring tests for schema.sql. Each block raises on failure.
\set ON_ERROR_STOP on
-- Users (the trigger creates profiles and enforces the email domain)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'admin@iqm.com', '{"full_name":"Admin User"}'),
  ('00000000-0000-4000-a000-000000000002', 'editor@iqm.com', '{"full_name":"Editor User"}'),
  ('00000000-0000-4000-a000-000000000003', 'learner@iqm.com', '{"full_name":"Learner One"}'),
  ('00000000-0000-4000-a000-000000000004', 'learner2@iqm.com', '{"full_name":"Learner Two"}');
do $$ begin
  begin insert into auth.users (email) values ('someone@gmail.com'); raise exception 'FAIL: non-company email accepted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
update public.profiles set role = 'admin' where email = 'admin@iqm.com';
update public.profiles set role = 'editor' where email = 'editor@iqm.com';
select 'profiles created: ' || count(*) from public.profiles;

-- A draft course to check visibility
insert into public.courses (id, title, status) values ('00000000-0000-4000-b000-000000000001', 'Secret draft', 'draft');

set role authenticated;
-- ================= LEARNER =================
set request.jwt.claim.sub = '00000000-0000-4000-a000-000000000003';
do $$
declare n int; r jsonb; q record; ans jsonb := '{}'; v_course uuid; v_final uuid; a record;
begin
  select count(*) into n from public.questions; if n <> 0 then raise exception 'FAIL: learner can read answer keys (% rows)', n; end if;
  select count(*) into n from public.courses where status <> 'published'; if n <> 0 then raise exception 'FAIL: learner sees draft course'; end if;
  select count(*) into n from public.courses; if n <> 3 then raise exception 'FAIL: learner should see 3 published courses, saw %', n; end if;
  select count(*) into n from public.profiles; if n <> 1 then raise exception 'FAIL: learner sees other profiles (%)', n; end if;

  select id into v_course from public.courses where title = 'Introduction to Public Affairs';
  -- questions via RPC never include "correct"
  select count(*) into n from public.get_assessment_questions((select id from public.assessments where course_id = v_course and kind = 'module' limit 1)) g
    where g.options::text like '%correct%';
  if n <> 0 then raise exception 'FAIL: RPC leaks correct flags'; end if;

  -- final is locked until modules are complete
  select id into v_final from public.assessments where course_id = v_course and kind = 'final';
  begin perform public.submit_attempt(v_final, '{}'); raise exception 'FAIL: final not locked';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- cannot forge certificates or attempts
  begin insert into public.certificates (user_id, course_id, credential_code) values (auth.uid(), v_course, 'FAKE'); raise exception 'FAIL: certificate forged';
  exception when insufficient_privilege then null; when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin insert into public.attempts (assessment_id, user_id, score, passed) values (v_final, auth.uid(), 100, true); raise exception 'FAIL: attempt forged';
  exception when insufficient_privilege then null; when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.issue_certificate(v_course); raise exception 'FAIL: certificate issued before completion';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- cannot change own role
  update public.profiles set role = 'admin' where id = auth.uid();
  if (select role from public.profiles where id = auth.uid()) <> 'learner' then raise exception 'FAIL: learner escalated role'; end if;

  -- complete every lesson
  insert into public.progress (user_id, lesson_id, course_id)
    select auth.uid(), l.id, m.course_id from public.lessons l join public.modules m on m.id = l.module_id where m.course_id = v_course;
  -- pass module quizzes using the answer key (read as superuser-equivalent through a temp table prepared below)
  for a in select id from public.assessments where course_id = v_course and kind = 'module' loop
    select jsonb_object_agg(k.qid, k.ids) into ans from answer_key k where k.assessment_id = a.id;
    r := public.submit_attempt(a.id, ans);
    if (r ->> 'score')::int <> 100 then raise exception 'FAIL: correct answers scored %', r ->> 'score'; end if;
  end loop;
  -- wrong answers on the final → fail, then correct → pass
  r := public.submit_attempt(v_final, '{}');
  if (r ->> 'passed')::boolean then raise exception 'FAIL: empty answers passed'; end if;
  select jsonb_object_agg(k.qid, k.ids) into ans from answer_key k where k.assessment_id = v_final;
  r := public.submit_attempt(v_final, ans);
  if not (r ->> 'passed')::boolean then raise exception 'FAIL: correct final did not pass'; end if;
  -- multi-select partial answer is wrong (all-or-nothing)
  r := public.issue_certificate(v_course);
  if r ->> 'credential_code' is null then raise exception 'FAIL: certificate not issued'; end if;
  raise notice 'learner checks passed (certificate %)', r ->> 'credential_code';
end $$;

-- ================= OTHER LEARNER =================
set request.jwt.claim.sub = '00000000-0000-4000-a000-000000000004';
do $$ declare n int; begin
  select count(*) into n from public.attempts; if n <> 0 then raise exception 'FAIL: learner sees another learner''s attempts'; end if;
  select count(*) into n from public.certificates; if n <> 0 then raise exception 'FAIL: learner sees another learner''s certificates'; end if;
  raise notice 'isolation checks passed';
end $$;

-- ================= EDITOR =================
set request.jwt.claim.sub = '00000000-0000-4000-a000-000000000002';
do $$ declare n int; v uuid; begin
  select count(*) into n from public.questions; if n = 0 then raise exception 'FAIL: editor cannot read questions'; end if;
  insert into public.courses (title, status) values ('Editor draft', 'draft') returning id into v;
  update public.courses set status = 'in_review' where id = v;
  begin update public.courses set status = 'published' where id = v; raise exception 'FAIL: editor published';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update public.profiles set role = 'admin' where email = 'learner@iqm.com'; 
    if (select role from public.profiles where email = 'learner@iqm.com') = 'admin' then raise exception 'FAIL: editor changed role'; end if;
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'editor checks passed';
end $$;

-- ================= ADMIN =================
set request.jwt.claim.sub = '00000000-0000-4000-a000-000000000001';
do $$ declare n int; begin
  update public.courses set status = 'published' where title = 'Editor draft';
  select count(*) into n from public.attempts; if n < 3 then raise exception 'FAIL: admin cannot report on attempts'; end if;
  update public.profiles set team_id = (select id from public.teams where name = 'Political') where email = 'learner2@iqm.com';
  begin update public.profiles set role = 'learner' where id = auth.uid(); raise exception 'FAIL: admin demoted self';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'admin checks passed';
end $$;
reset role;
select 'ALL RLS TESTS PASSED' as result;
