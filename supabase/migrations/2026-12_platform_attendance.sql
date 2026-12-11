-- 출결 — 학생 한 명의 하루 한 줄. 등원·하원 시각, 결석, 메모. 여러 번 실행해도 안전.
-- 줄이 없으면 미처리. 결석이면 시각은 비운다. 날짜는 한국 시각 기준.
create table if not exists public.attendance (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  in_at timestamptz,
  out_at timestamptz,
  absent boolean not null default false,
  memo text not null default '',
  marked_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, day)
);
create index if not exists attendance_day_idx on public.attendance (day);

alter table public.attendance enable row level security;
drop policy if exists "own or staff read attendance" on public.attendance;
create policy "own or staff read attendance" on public.attendance
  for select to authenticated
  using (student_id = auth.uid() or public.sees_student(student_id));
