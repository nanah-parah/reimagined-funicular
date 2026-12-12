-- 학교 기출 · OMR 모의고사 · 누적 성적표(원장 12-12). 여러 번 실행해도 안전합니다.
-- 실행 순서: 2026-12_platform_teacher_scope.sql 뒤(sees_student 를 씁니다).
--            오답 원인 표(2026-12_platform_wrong_causes.sql)가 있으면 그 뒤가 좋지만, 없어도 돌아갑니다.
--
-- 원칙
--  · 학교 기출은 원장·부원장·선생님만 봅니다. 학생에게는 어떤 정책도 열지 않습니다.
--  · 정답(school_exam_answers)과 오답 경로 사전(school_exam_traps)은 읽기 정책이 없습니다. 서버만 읽습니다.
--  · 원본 시험지 PDF 는 비공개 보관함(school-exams)에 두고, 선생님 화면에서 잠깐 열리는 주소로만 엽니다.
--  · OMR 모양은 학교마다 다릅니다. 시험마다 구성(객관식·단답형·서술형 수, 선택지 수)을 갖고,
--    자주 쓰는 구성은 학교 양식(omr_forms)으로 저장해 다시 씁니다.
--  · 채점은 OMR 과 서답형 답안에 적힌 최종 답으로만 합니다. 오답 원인은 사전에 등록된 값과 같을 때만
--    '후보'로 남기고(가설), 없으면 미상('')으로 둡니다.

-- ───────── 단원 묶음: 성적표의 A·B·C… ─────────
-- 소단원을 묶은 학원 단원. 과정마다 순서대로. 성적표의 글자는 이 순서로 붙습니다.
create table if not exists public.exam_units (
  course text not null,
  ord int not null,
  name text not null,
  primary key (course, name)
);

insert into public.exam_units (course, ord, name) values
  ('공통수학2', 1, '집합과 부분집합'),
  ('공통수학2', 2, '집합의 연산'),
  ('공통수학2', 3, '명제'),
  ('공통수학2', 4, '함수와 일대일대응'),
  ('공통수학2', 5, '합성함수와 역함수'),
  ('공통수학2', 6, '유리함수'),
  ('공통수학2', 7, '무리함수'),
  ('미적분Ⅰ', 1, '연속·미분계수와 미분가능성'),
  ('미적분Ⅰ', 2, '극대·극소와 최대·최소'),
  ('미적분Ⅰ', 3, '방정식·부등식의 활용'),
  ('미적분Ⅰ', 4, '속도·가속도와 변화율'),
  ('미적분Ⅰ', 5, '부정적분'),
  ('미적분Ⅰ', 6, '정적분'),
  ('미적분Ⅰ', 7, '정적분의 활용(넓이)')
on conflict (course, name) do nothing;

-- ───────── 학교 OMR 양식 ─────────
-- layout: [{"kind":"객관식","count":18,"choices":5,"prefix":"","points":4}, {"kind":"서술형","count":5,"prefix":"서","points":6}]
create table if not exists public.omr_forms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,                          -- '인천고 양식'
  school text not null default '',
  layout jsonb not null default '[]',
  created_by uuid references public.profiles (id) on delete set null
);

-- ───────── 학교 기출 시험지 ─────────
create table if not exists public.school_exams (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  school text not null,                        -- 문일여고
  short text not null default '',              -- 문일 (성적표 문항 표기)
  grade text not null,                         -- 고2 (학생 정보의 학년 글 그대로)
  year int not null check (year between 2000 and 2100),
  semester int not null check (semester in (1, 2)),
  kind text not null check (kind in ('중간', '기말')),
  course text not null default '',             -- 미적분Ⅰ
  scope text not null default '',              -- 범위 메모
  layout jsonb not null default '[]',          -- 이 시험의 OMR 구성(양식에서 가져와도 시험마다 따로 남깁니다)
  pdf_path text,                               -- school-exams 보관함 안의 원본 시험지
  memo text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  unique (school, grade, year, semester, kind, course)
);
create index if not exists school_exams_find_idx on public.school_exams (grade, semester, kind, year desc);

create table if not exists public.school_exam_items (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.school_exams (id) on delete cascade,
  no int not null,                             -- OMR 순서 1, 2, 3 …
  kind text not null check (kind in ('객관식', '단답형', '서술형')),
  label text not null,                         -- 13 · 단2 · 서5
  choices int not null default 5 check (choices between 2 and 10),
  points numeric(6, 2) not null default 0,
  answer_kind text not null default '객관식',  -- 채점 방법(lib/platform/grading.ts 의 ANSWER_KINDS)
  unit text not null default '',               -- exam_units.name
  topic text not null default '',              -- 소단원(성적표의 '유형')
  parah_code text not null default '',         -- 유형 체계 코드(있으면 오답 원인 이름표와 이어짐)
  unique (exam_id, no)
);
create index if not exists school_exam_items_exam_idx on public.school_exam_items (exam_id, no);

-- 정답: 정책 없음 = 서버만 읽습니다
create table if not exists public.school_exam_answers (
  item_id uuid primary key references public.school_exam_items (id) on delete cascade,
  answer text not null
);

-- 오답 경로 사전(기출): 오답 원인 스레드의 item_traps 와 같은 꼴. cause 는 문항 parah_code 의 type_causes.key
create table if not exists public.school_exam_traps (
  item_id uuid not null references public.school_exam_items (id) on delete cascade,
  value text not null,                         -- 학생이 낼 꼴(객관식은 ①~⑤ 또는 숫자)
  cause text not null,
  how text not null default '',
  primary key (item_id, value, cause)
);

-- ───────── 시험 대비 묶음(누적 성적표 한 장의 범위) ─────────
create table if not exists public.exam_preps (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,                         -- 고2 2학기 기말 대비
  grade text not null,
  year int not null,
  semester int not null check (semester in (1, 2)),
  kind text not null check (kind in ('중간', '기말')),
  course text not null default '',
  scope text not null default '',              -- 도함수의 활용 ∼ 정적분의 활용
  created_by uuid references public.profiles (id) on delete set null
);

create table if not exists public.exam_prep_rounds (
  prep_id uuid not null references public.exam_preps (id) on delete cascade,
  exam_id uuid not null references public.school_exams (id) on delete cascade,
  ord int not null default 1,
  primary key (prep_id, exam_id)
);

-- ───────── 학생 답안(OMR 한 장) ─────────
create table if not exists public.exam_sheets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  prep_id uuid not null references public.exam_preps (id) on delete cascade,
  exam_id uuid not null references public.school_exams (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  taken_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  entered_by uuid references public.profiles (id) on delete set null,
  unique (prep_id, exam_id, student_id)
);
create index if not exists exam_sheets_student_idx on public.exam_sheets (student_id, taken_on);

-- 문항 한 줄: 낸 답 · 판정 · 원인 후보
--   verdict: correct 맞음 · wrong 틀림 · blank 무응답 · pending 정답 미등록
--   cause:   null 아직 안 읽음 · '' 미상 · type_causes.key(여럿이면 |)
create table if not exists public.exam_marks (
  sheet_id uuid not null references public.exam_sheets (id) on delete cascade,
  item_id uuid not null references public.school_exam_items (id) on delete cascade,
  submitted text not null default '',
  verdict text not null check (verdict in ('correct', 'wrong', 'blank', 'pending')),
  overridden boolean not null default false,   -- 선생님이 판정을 바꿈
  cause text,
  primary key (sheet_id, item_id)
);

-- ───────── 행 단위 보안 ─────────
alter table public.exam_units enable row level security;
alter table public.omr_forms enable row level security;
alter table public.school_exams enable row level security;
alter table public.school_exam_items enable row level security;
alter table public.school_exam_answers enable row level security;
alter table public.school_exam_traps enable row level security;
alter table public.exam_preps enable row level security;
alter table public.exam_prep_rounds enable row level security;
alter table public.exam_sheets enable row level security;
alter table public.exam_marks enable row level security;

drop policy if exists "staff read exam units" on public.exam_units;
create policy "staff read exam units" on public.exam_units for select to authenticated using (public.is_staff());
drop policy if exists "staff read omr forms" on public.omr_forms;
create policy "staff read omr forms" on public.omr_forms for select to authenticated using (public.is_staff());
drop policy if exists "staff read school exams" on public.school_exams;
create policy "staff read school exams" on public.school_exams for select to authenticated using (public.is_staff());
drop policy if exists "staff read school exam items" on public.school_exam_items;
create policy "staff read school exam items" on public.school_exam_items for select to authenticated using (public.is_staff());
drop policy if exists "staff read exam preps" on public.exam_preps;
create policy "staff read exam preps" on public.exam_preps for select to authenticated using (public.is_staff());
drop policy if exists "staff read exam prep rounds" on public.exam_prep_rounds;
create policy "staff read exam prep rounds" on public.exam_prep_rounds for select to authenticated using (public.is_staff());
-- 답안: 원장·부원장은 모두, 선생님은 맡은 반 학생만. 학생 본인도 열지 않습니다(성적표는 선생님이 건넵니다).
drop policy if exists "staff read exam sheets" on public.exam_sheets;
create policy "staff read exam sheets" on public.exam_sheets for select to authenticated using (public.sees_student(student_id));
drop policy if exists "staff read exam marks" on public.exam_marks;
create policy "staff read exam marks" on public.exam_marks for select to authenticated
  using (exists (select 1 from public.exam_sheets s where s.id = sheet_id and public.sees_student(s.student_id)));
-- school_exam_answers · school_exam_traps: 정책 없음. 쓰기는 어느 표든 서버(역할 확인 뒤)만 합니다.

-- ───────── 원본 시험지 보관함(비공개) ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-exams', 'school-exams', false, 52428800, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- ───────── 학생 기록에 잇는 보기: 기출 모의고사의 오답 줄 ─────────
-- 오답 원인 스레드의 student_mistakes 와 같은 열 + source. 학기: 3~8월 1학기, 9~2월 2학기(1·2월은 앞 해의 2학기).
create or replace view public.exam_mistakes with (security_invoker = on) as
select
  s.student_id,
  s.updated_at as created_at,
  s.taken_on as day,
  case
    when extract(month from s.taken_on) between 3 and 8 then extract(year from s.taken_on)::int || '-1'
    when extract(month from s.taken_on) >= 9 then extract(year from s.taken_on)::int || '-2'
    else (extract(year from s.taken_on)::int - 1) || '-2'
  end as term,
  i.parah_code as code,
  m.item_id,
  m.submitted,
  m.cause,
  'school_exam'::text as source,
  s.id as source_id
from public.exam_marks m
join public.exam_sheets s on s.id = m.sheet_id
join public.school_exam_items i on i.id = m.item_id
where m.verdict in ('wrong', 'blank');
