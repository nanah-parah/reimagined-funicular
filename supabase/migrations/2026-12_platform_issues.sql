-- 출제 · 숙제 · 재출제 나누기 (매쓰플랫의 세 동사). 여러 번 실행해도 안전.
--   출제  = 이 학생이 이 책을 갖는다            → book_issues (학생 × 교재 × 회차)
--   숙제  = 그 책에서 오늘 풀 번호 범위          → assignments (issue_id 로 출제에 매달림)
--   재출제 = 같은 책을 한 번 더 (2회독, 3회독)   → book_issues.round
-- 출제를 취소하면 그 회차의 숙제는 함께 지워지지만, 학생이 놓은 답(attempts)은 지우지 않는다.

create table if not exists public.book_issues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  student_id uuid not null references public.profiles (id) on delete cascade,
  textbook_id uuid not null references public.textbooks (id) on delete cascade,
  round smallint not null default 1 check (round between 1 and 9),
  unique (student_id, textbook_id, round)
);
create index if not exists book_issues_student_idx on public.book_issues (student_id);

alter table public.assignments add column if not exists issue_id uuid references public.book_issues (id) on delete cascade;
alter table public.assignments add column if not exists round smallint not null default 1;
create index if not exists assignments_issue_idx on public.assignments (issue_id);

-- 몇 회독째에 놓은 답인지. 2회독은 1회독에서 맞힌 문항도 다시 받는다.
alter table public.attempts add column if not exists round smallint not null default 1;

alter table public.book_issues enable row level security;
drop policy if exists "own or staff read issues" on public.book_issues;
create policy "own or staff read issues" on public.book_issues
  for select to authenticated
  using (student_id = auth.uid() or public.sees_student(student_id));

-- 이미 낸 교재 과제를 출제로 옮겨 적는다(1회독).
insert into public.book_issues (student_id, textbook_id, created_by, created_at)
select a.student_id, a.textbook_id, (array_agg(a.created_by order by a.created_at))[1], min(a.created_at)
from public.assignments a
where a.textbook_id is not null and a.student_id is not null
group by a.student_id, a.textbook_id
on conflict (student_id, textbook_id, round) do nothing;

insert into public.book_issues (student_id, textbook_id, created_by, created_at)
select d.student_id, a.textbook_id, (array_agg(a.created_by order by a.created_at))[1], min(a.created_at)
from public.assignments a
join public.student_details d on d.class_id = a.class_id
where a.textbook_id is not null and a.class_id is not null
group by d.student_id, a.textbook_id
on conflict (student_id, textbook_id, round) do nothing;

update public.assignments a set issue_id = i.id
from public.book_issues i
where a.issue_id is null and a.student_id = i.student_id and a.textbook_id = i.textbook_id and i.round = 1;
