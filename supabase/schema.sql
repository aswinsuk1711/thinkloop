-- ThinkLoop v1.0 schema
-- Run in the Supabase SQL Editor for a new project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null check (role in ('coach', 'learner')),
  created_at timestamptz not null default now()
);

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id),
  title text not null,
  description text not null,
  objective text not null,
  rubric text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  learner_id uuid not null references public.profiles(id),
  status text not null default 'assigned'
    check (status in ('assigned', 'submitted', 'completed')),
  created_at timestamptz not null default now(),
  unique (challenge_id, learner_id)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  learner_id uuid not null references public.profiles(id),
  answer text not null,
  version integer not null check (version > 0),
  created_at timestamptz not null default now(),
  unique (assignment_id, version)
);

create index if not exists assignments_learner_created_idx
  on public.assignments (learner_id, created_at desc);
create index if not exists assignments_challenge_idx
  on public.assignments (challenge_id);
create index if not exists submissions_assignment_version_idx
  on public.submissions (assignment_id, version desc);

-- A profile is created automatically from the signup metadata supplied by Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text;
begin
  requested_role := new.raw_user_meta_data ->> 'role';

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'User'),
    case when requested_role in ('coach', 'learner') then requested_role else 'learner' end
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.challenges enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;

-- Security-definer predicates keep cross-table RLS checks from recursively
-- invoking each other's policies while preserving the same participant rules.
create or replace function public.is_assigned_learner(
  p_challenge_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a
    where a.challenge_id = p_challenge_id
      and a.learner_id = (select auth.uid())
  );
$$;

create or replace function public.is_challenge_coach(
  p_challenge_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
    where c.id = p_challenge_id
      and c.coach_id = (select auth.uid())
  );
$$;

create or replace function public.is_assignment_coach(
  p_assignment_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    join public.challenges c on c.id = a.challenge_id
    where a.id = p_assignment_id
      and c.coach_id = (select auth.uid())
  );
$$;

create or replace function public.can_assign_challenge(
  p_challenge_id uuid,
  p_learner_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.challenges c
    join public.profiles learner on learner.id = p_learner_id
    where c.id = p_challenge_id
      and c.coach_id = (select auth.uid())
      and learner.role = 'learner'
  );
$$;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles for select
to authenticated
using (id = (select auth.uid()));

drop policy if exists "Coaches can create challenges" on public.challenges;
create policy "Coaches can create challenges"
on public.challenges for insert
to authenticated
with check (
  coach_id = (select auth.uid())
  and exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role = 'coach'
  )
);

drop policy if exists "Coaches and assigned learners can view challenges" on public.challenges;
create policy "Coaches and assigned learners can view challenges"
on public.challenges for select
to authenticated
using (
  coach_id = (select auth.uid())
  or public.is_assigned_learner(id)
);

drop policy if exists "Coaches can delete own challenges" on public.challenges;
create policy "Coaches can delete own challenges"
on public.challenges for delete
to authenticated
using (coach_id = (select auth.uid()));

drop policy if exists "Coaches can assign challenges" on public.assignments;
create policy "Coaches can assign challenges"
on public.assignments for insert
to authenticated
with check (public.can_assign_challenge(challenge_id, learner_id));

drop policy if exists "Participants can view assignments" on public.assignments;
create policy "Participants can view assignments"
on public.assignments for select
to authenticated
using (
  learner_id = (select auth.uid())
  or public.is_challenge_coach(challenge_id)
);

-- This mirrors the v1 guide. Restrict client updates to status in the UI;
-- a later release can replace this broad row policy with a narrow RPC.
drop policy if exists "Learners can update own assignment status" on public.assignments;
create policy "Learners can update own assignment status"
on public.assignments for update
to authenticated
using (learner_id = (select auth.uid()))
with check (learner_id = (select auth.uid()));

drop policy if exists "Learners can create submissions" on public.submissions;
create policy "Learners can create submissions"
on public.submissions for insert
to authenticated
with check (
  learner_id = (select auth.uid())
  and exists (
    select 1 from public.assignments a
    where a.id = assignment_id
      and a.learner_id = (select auth.uid())
  )
);

drop policy if exists "Learners and their coaches can view submissions" on public.submissions;
create policy "Learners and their coaches can view submissions"
on public.submissions for select
to authenticated
using (
  learner_id = (select auth.uid())
  or public.is_assignment_coach(assignment_id)
);

-- Resolves a registered learner by email and inserts an assignment atomically.
create or replace function public.assign_challenge(
  p_challenge_id uuid,
  p_learner_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_learner_id uuid;
  v_assignment_id uuid;
begin
  if not exists (
    select 1 from public.challenges
    where id = p_challenge_id
      and coach_id = (select auth.uid())
  ) then
    raise exception 'Challenge not found or unauthorized';
  end if;

  select id into v_learner_id
  from public.profiles
  where lower(email) = lower(trim(p_learner_email))
    and role = 'learner';

  if v_learner_id is null then
    raise exception 'Registered learner not found';
  end if;

  insert into public.assignments (challenge_id, learner_id)
  values (p_challenge_id, v_learner_id)
  returning id into v_assignment_id;

  return v_assignment_id;
end;
$$;

-- Serializes submissions for an assignment so concurrent attempts receive
-- distinct, monotonically increasing versions and status changes commit together.
create or replace function public.submit_answer(
  p_assignment_id uuid,
  p_answer text
)
returns table (id uuid, version integer, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_learner_id uuid;
  v_next_version integer;
  v_submission_id uuid;
  v_created_at timestamptz;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  if nullif(btrim(p_answer), '') is null then
    raise exception 'Answer cannot be empty';
  end if;

  select a.learner_id into v_learner_id
  from public.assignments a
  where a.id = p_assignment_id
  for update;

  if v_learner_id is null or v_learner_id <> (select auth.uid()) then
    raise exception 'Assignment not found or unauthorized';
  end if;

  select coalesce(max(s.version), 0) + 1 into v_next_version
  from public.submissions s
  where s.assignment_id = p_assignment_id;

  insert into public.submissions (assignment_id, learner_id, answer, version)
  values (p_assignment_id, v_learner_id, btrim(p_answer), v_next_version)
  returning submissions.id, submissions.created_at
    into v_submission_id, v_created_at;

  update public.assignments
  set status = 'submitted'
  where assignments.id = p_assignment_id;

  return query select v_submission_id, v_next_version, v_created_at;
end;
$$;

revoke all on function public.assign_challenge(uuid, text) from public;
grant execute on function public.assign_challenge(uuid, text) to authenticated;
revoke all on function public.submit_answer(uuid, text) from public;
grant execute on function public.submit_answer(uuid, text) to authenticated;
revoke all on function public.is_assigned_learner(uuid) from public;
grant execute on function public.is_assigned_learner(uuid) to authenticated;
revoke all on function public.is_challenge_coach(uuid) from public;
grant execute on function public.is_challenge_coach(uuid) to authenticated;
revoke all on function public.is_assignment_coach(uuid) from public;
grant execute on function public.is_assignment_coach(uuid) to authenticated;
revoke all on function public.can_assign_challenge(uuid, uuid) from public;
grant execute on function public.can_assign_challenge(uuid, uuid) to authenticated;

grant select on public.profiles to authenticated;
grant select, insert, delete on public.challenges to authenticated;
grant select, insert, update on public.assignments to authenticated;
grant select, insert on public.submissions to authenticated;
