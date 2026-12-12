-- 고양이 응원 — 학교별 시험기간과 학생 생일. 여러 번 실행해도 안전.
-- 시험기간: 관리 › 시험기간 에서 원장·부원장이 적는다. 학생 학교·학년과 맞으면 '시험 N일 전부터 끝날 때까지' 고양이가 응원한다.
-- 생일: 등록할 때 받는 생년월일 여섯 자리(YYMMDD)를 학생 정보에 남긴다. 예전에 등록한 학생은 관리 › 원생 에서 적는다.

create table if not exists public.exam_periods (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  school text not null,
  grades text[] not null default '{}',        -- 비우면 그 학교 모든 학년. 값은 학생 정보의 학년 글 그대로(고1, 중3 …)
  term text not null,                         -- 1학기 중간 · 1학기 기말 · 2학기 중간 · 2학기 기말
  starts date not null,
  ends date not null,
  lead_days int not null default 7 check (lead_days between 0 and 30),
  scope text not null default '',             -- 범위 메모
  created_by uuid references public.profiles (id) on delete set null,
  check (ends >= starts)
);
create index if not exists exam_periods_dates_idx on public.exam_periods (ends, starts);

alter table public.exam_periods enable row level security;
drop policy if exists "staff read exam periods" on public.exam_periods;
create policy "staff read exam periods" on public.exam_periods
  for select to authenticated
  using (public.is_staff());
-- 쓰기는 서버(원장·부원장 확인 뒤)에서만.

alter table public.student_details add column if not exists birth text not null default '';
