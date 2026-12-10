-- 파라 플랫폼 3단계 — 과제(교재 번호 범위를 반이나 학생에게)
-- 2026-12_platform_textbooks.sql 다음에 실행합니다. (여러 번 실행해도 안전)

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  textbook_id uuid not null references public.textbooks (id) on delete cascade,
  title text not null default '',          -- p.84–88 · 나머지정리
  seq_from text not null,                  -- 0099
  seq_to text not null,                    -- 0138
  class_id uuid references public.classes (id) on delete cascade,
  student_id uuid references public.profiles (id) on delete cascade,
  due_on date,
  check (class_id is not null or student_id is not null)
);
create index if not exists assignments_class_idx on public.assignments (class_id);
create index if not exists assignments_student_idx on public.assignments (student_id);

alter table public.assignments enable row level security;

-- 학생은 자기 반이나 자기에게 낸 과제만 본다.
drop policy if exists "own or staff read assignments" on public.assignments;
create policy "own or staff read assignments" on public.assignments
  for select to authenticated
  using (
    public.is_staff()
    or student_id = auth.uid()
    or class_id = (select class_id from public.student_details where student_id = auth.uid())
  );
