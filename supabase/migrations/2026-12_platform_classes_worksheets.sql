-- 파라 플랫폼 4·5단계 — 반 관리, 문항 본문, 쌍둥이, 학습지, 오답 다시 풀기
-- 2026-12_platform_student_phone.sql 다음에 실행합니다. (여러 번 실행해도 안전)
--
-- 원칙
--  · 반의 담당 선생님은 원장·부원장·강사 누구나 될 수 있다. 함께 보는 선생님은 기록 열람만.
--  · 문항 본문은 자체교재(ELICIT·쌍둥이)만 저장한다. 시중교재 원문은 넣지 않는다.
--  · 본문도 정답처럼 서버가 꺼내 그린다. 브라우저에서는 학원 사람만 읽는다.
--  · 쌍둥이는 유형(parah 코드)마다 단계(0 숫자 · 1 경계 · 2 뒤집기 · 3 결합)를 단 자체 문항이다.

-- ───────── 반 ─────────
alter table public.classes add column if not exists schedule text not null default '';      -- 화·목 18:00
alter table public.classes add column if not exists capacity int not null default 4;        -- 한 반 정원
alter table public.classes add column if not exists co_teacher_id uuid references public.profiles (id) on delete set null;

-- ───────── 문항 본문 (자체교재·쌍둥이) ─────────
create table if not exists public.item_bodies (
  item_id uuid primary key references public.items (id) on delete cascade,
  body text not null,                       -- 한국어 문장 + $수식$ (LaTeX)
  choices text not null default '',         -- 객관식 선택지 다섯 줄. 없으면 빈칸.
  points numeric,                           -- 배점 (서술형 칸의 "/ 6점")
  updated_at timestamptz not null default now()
);
alter table public.item_bodies enable row level security;
drop policy if exists "staff read item bodies" on public.item_bodies;
create policy "staff read item bodies" on public.item_bodies
  for select to authenticated using (public.is_staff());

-- 쌍둥이 단계와 씨앗. 쌍둥이도 items 의 한 줄이고(교재 '쌍둥이'), 정답은 item_answers 에 있다.
alter table public.items add column if not exists twin_step smallint check (twin_step between 0 and 3);
alter table public.items add column if not exists twin_of uuid references public.items (id) on delete set null;
create index if not exists items_twin_idx on public.items (parah_code, twin_step) where twin_step is not null;

-- ───────── 학습지 ─────────
create table if not exists public.worksheets (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity,   -- 학습지 03 의 03
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  form text not null check (form in ('basic', 'essay', 'drill', 'rebuild')),
  palette text not null default 'snow',
  word_a text not null default '',          -- Divide
  word_b text not null default '',          -- Remain
  lead text not null default '',            -- six questions, one evening.
  stanza text not null default '',          -- A DIVISION LEAVES ONE NUMBER BEHIND, …
  category text not null default '',        -- 공통수학1 · 나머지정리
  note text not null default '',            -- 기본형 · 6문항
  for_label text not null default ''        -- 받는 사람 (반 이름이나 학생 이름)
);

create table if not exists public.worksheet_items (
  worksheet_id uuid not null references public.worksheets (id) on delete cascade,
  pos int not null,                         -- 1부터. 왼쪽 단 위→아래, 그다음 오른쪽 단
  item_id uuid not null references public.items (id) on delete cascade,
  label text not null default '',           -- 리빌드 표지: ORIGIN · STEP 0 숫자 …
  primary key (worksheet_id, pos)
);

-- 과제는 교재 번호 범위이거나 학습지 한 장이다.
alter table public.assignments add column if not exists worksheet_id uuid references public.worksheets (id) on delete cascade;
alter table public.assignments alter column textbook_id drop not null;
alter table public.assignments alter column seq_from drop not null;
alter table public.assignments alter column seq_to drop not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'assignments_source_check') then
    alter table public.assignments add constraint assignments_source_check
      check (worksheet_id is not null or (textbook_id is not null and seq_from is not null and seq_to is not null));
  end if;
end $$;
create index if not exists assignments_worksheet_idx on public.assignments (worksheet_id);

alter table public.worksheets enable row level security;
alter table public.worksheet_items enable row level security;

-- 학원 사람은 모두, 학생은 자기에게 낸 학습지만(과제 정책이 거른 것) 읽는다.
drop policy if exists "staff or assigned read worksheets" on public.worksheets;
create policy "staff or assigned read worksheets" on public.worksheets
  for select to authenticated
  using (public.is_staff() or exists (select 1 from public.assignments a where a.worksheet_id = worksheets.id));

drop policy if exists "staff or assigned read worksheet items" on public.worksheet_items;
create policy "staff or assigned read worksheet items" on public.worksheet_items
  for select to authenticated
  using (public.is_staff() or exists (select 1 from public.assignments a where a.worksheet_id = worksheet_items.worksheet_id));
