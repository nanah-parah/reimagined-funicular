-- 파라 플랫폼 1단계 — 계정, 반, 보호자, 관리 기록
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 한 번 실행하세요. (여러 번 실행해도 안전)
-- ※ 플랫폼 코드를 배포하기 "전"에 실행합니다.
--
-- 원칙
--  · 아이디는 학원이 발급한다(parah-2601, parah-t01). 첫 비밀번호는 생년월일 6자리.
--  · 다섯 번 틀리면 잠기고, 원장·부원장·담당 강사가 푼다.
--  · 학생은 자기 기록만 본다. 쓰기는 모두 서버(역할 확인 뒤)에서만 한다.
--  · 사전 진단·설명회 응답은 원장만 본다. 학생 계정이 생겨도 열리지 않게 정책을 좁힌다.

-- ───────── 사람 ─────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  login_id text not null unique,
  name text not null,
  role text not null check (role in ('director', 'vice', 'teacher', 'student')),
  status text not null default 'active' check (status in ('active', 'paused', 'left')),
  failed_attempts int not null default 0,
  locked_at timestamptz
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null unique,
  teacher_id uuid references public.profiles (id) on delete set null
);

create table if not exists public.student_details (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  grade text not null default '',
  school text not null default '',
  class_id uuid references public.classes (id) on delete set null,
  career_hope text not null default '',
  consent_privacy_at timestamptz,          -- [필수] 개인정보 수집·이용
  consent_diagnosis boolean not null default false  -- [선택] 사전 진단 응답을 원장이 볼 수 있음
);

create table if not exists public.guardians (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default '',
  relation text not null default '',
  phone text not null default '',
  phone_alt text not null default '',
  sms_attendance boolean not null default true,
  sms_notice boolean not null default false
);
create index if not exists guardians_student_idx on public.guardians (student_id);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.profiles (id) on delete set null,
  text text not null
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- ───────── 역할 확인 함수 ─────────
-- security definer: 정책 안에서 profiles 를 다시 읽어도 재귀가 생기지 않게.
create or replace function public.my_role()
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- 원장 판정. (기존 /admin 이메일 계정은 이 파일 맨 아래에서 원장 프로필을 받는다.)
create or replace function public.is_director()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.my_role() = 'director', false);
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_director() or coalesce(public.my_role() in ('vice', 'teacher'), false);
$$;

-- ───────── 행 단위 보안 ─────────
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.student_details enable row level security;
alter table public.guardians enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists "self or staff read profiles" on public.profiles;
create policy "self or staff read profiles" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

drop policy if exists "self or staff read student details" on public.student_details;
create policy "self or staff read student details" on public.student_details
  for select to authenticated
  using (student_id = auth.uid() or public.is_staff());

drop policy if exists "staff read classes" on public.classes;
create policy "staff read classes" on public.classes
  for select to authenticated
  using (public.is_staff());

drop policy if exists "staff read guardians" on public.guardians;
create policy "staff read guardians" on public.guardians
  for select to authenticated
  using (public.is_staff());

drop policy if exists "director reads audit log" on public.audit_log;
create policy "director reads audit log" on public.audit_log
  for select to authenticated
  using (public.is_director() or public.my_role() = 'vice');

-- 쓰기 정책은 두지 않는다 → 브라우저에서는 어떤 쓰기도 막힘. 서버(서비스 키)만 쓴다.

-- ───────── 기존 사전 진단·설명회: 원장만 ─────────
drop policy if exists "authenticated can read submissions" on public.submissions;
create policy "authenticated can read submissions" on public.submissions
  for select to authenticated using (public.is_director());
drop policy if exists "authenticated can update submissions" on public.submissions;
create policy "authenticated can update submissions" on public.submissions
  for update to authenticated using (public.is_director()) with check (public.is_director());
drop policy if exists "authenticated can delete submissions" on public.submissions;
create policy "authenticated can delete submissions" on public.submissions
  for delete to authenticated using (public.is_director());

do $$
begin
  if to_regclass('public.seminar_responses') is not null then
    execute 'drop policy if exists "authenticated can read seminar" on public.seminar_responses';
    execute 'create policy "authenticated can read seminar" on public.seminar_responses
               for select to authenticated using (public.is_director())';
    execute 'drop policy if exists "authenticated can update seminar" on public.seminar_responses';
    execute 'create policy "authenticated can update seminar" on public.seminar_responses
               for update to authenticated using (public.is_director()) with check (public.is_director())';
    execute 'drop policy if exists "authenticated can delete seminar" on public.seminar_responses';
    execute 'create policy "authenticated can delete seminar" on public.seminar_responses
               for delete to authenticated using (public.is_director())';
  end if;
end $$;

-- ───────── 원장 계정 이어 붙이기 ─────────
-- 지금 /admin 에 쓰는 이메일 계정을 원장 프로필로 등록한다.
-- 플랫폼에서는 아이디 parah-director 또는 그 이메일로 들어온다. 비밀번호는 지금 것 그대로.
insert into public.profiles (id, login_id, name, role)
select u.id,
       case when row_number() over (order by u.created_at) = 1
            then 'parah-director'
            else 'parah-director-' || row_number() over (order by u.created_at) end,
       '원장',
       'director'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
