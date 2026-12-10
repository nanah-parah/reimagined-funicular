-- 파라 플랫폼 2단계 — 유형 체계, 교재와 정답, 풀이 기록
-- 2026-12_platform_accounts.sql 다음에 실행합니다. (여러 번 실행해도 안전)
--
-- 원칙
--  · 시중교재는 번호·정답·유형만 저장한다. 문제 원문은 저장하지 않는다.
--  · 정답(item_answers)은 어떤 브라우저도 읽을 수 없다. 읽기 정책을 두지 않는다.
--    채점은 서버가 값으로 하고, 학생에게는 맞음·틀림·선생님 확인만 돌려준다.
--  · RADIX·OPUS 는 층 이름만 열어 둔다. 파일이 오면 같은 표에 교재로 들어온다.

-- ───────── 유형 체계 (parah 코드) ─────────
create table if not exists public.types (
  code text primary key,                 -- P1-03-J
  unit text not null default '',         -- 03 나머지 정리
  name text not null,                    -- 조립제법 — ax+b로 나누기
  step1 text not null default '',
  step2 text not null default '',
  wrong_paths text not null default '',  -- 자주 나오는 오답 경로 (/ 로 나눔)
  concept_head text not null default '', -- ELICIT 개념 머리
  radix_rep text not null default '',
  opus_rep text not null default '',
  next_step text not null default '',
  director_check text not null default '',
  updated_at timestamptz not null default now()
);

-- ───────── 교재 ─────────
create table if not exists public.textbooks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,                    -- 마플시너지
  subject text not null default '공통수학1',
  part text not null default '',          -- Ⅰ 다항식
  kind text not null check (kind in ('market', 'own')),
  layer text check (layer in ('RADIX', 'ELICIT', 'OPUS')),  -- 자체교재 층. 시중교재는 비움.
  unique (title, subject, part)
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks (id) on delete cascade,
  seq text not null,                      -- 0281 (교재 안의 고유 번호)
  book_no text not null default '',       -- 서01, 01 (교재에 찍힌 번호)
  item_code text not null default '',     -- 25646-0281
  source_type text not null default '',   -- M1-02-23 (교재 자체 유형)
  parah_code text not null default '',    -- P1-03-J
  answer_kind text not null default '수',
  director_check text not null default '',
  memo text not null default '',
  step_points text not null default '',   -- 서술형 단계 배점 4·4·2
  unique (textbook_id, seq)
);
create index if not exists items_parah_idx on public.items (parah_code);

-- 정답은 따로. 읽기 정책 없음 = 서버(서비스 키)만 읽는다.
create table if not exists public.item_answers (
  item_id uuid primary key references public.items (id) on delete cascade,
  answer text not null
);

-- ───────── 풀이 기록 ─────────
create table if not exists public.attempts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  submitted text not null,
  verdict text not null check (verdict in ('correct', 'wrong', 'pending')),
  graded_by uuid references public.profiles (id) on delete set null,  -- 선생님이 판정을 바꾼 경우
  graded_at timestamptz
);
create index if not exists attempts_student_idx on public.attempts (student_id, created_at desc);
create index if not exists attempts_pending_idx on public.attempts (verdict) where verdict = 'pending';

-- ───────── 행 단위 보안 ─────────
alter table public.types enable row level security;
alter table public.textbooks enable row level security;
alter table public.items enable row level security;
alter table public.item_answers enable row level security;
alter table public.attempts enable row level security;

-- 문항의 번호·답 종류는 로그인한 사람이면 읽는다(학생 화면이 입력 칸을 고르는 데 필요). 정답은 없다.
drop policy if exists "signed in read types" on public.types;
create policy "signed in read types" on public.types for select to authenticated using (true);
drop policy if exists "signed in read textbooks" on public.textbooks;
create policy "signed in read textbooks" on public.textbooks for select to authenticated using (true);
drop policy if exists "signed in read items" on public.items;
create policy "signed in read items" on public.items for select to authenticated using (true);

drop policy if exists "self or staff read attempts" on public.attempts;
create policy "self or staff read attempts" on public.attempts
  for select to authenticated
  using (student_id = auth.uid() or public.is_staff());

-- item_answers: 정책 없음. 쓰기 정책도 어디에도 없음.
