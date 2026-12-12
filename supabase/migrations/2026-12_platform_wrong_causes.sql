-- 오답 원인 읽기(원장 12-12): 오답 경로 사전 · 학생별 실수 기록 · 선생님 관찰
--
-- 렌즈의 다섯 층(원장 12-12 '면밀하게, 층위를 두고'). 위 층의 판단이 아래 층의 가설을 덮는다.
--  1 문항 층  낸 값 · 시도 횟수 · 첫 답과 고친 답 · 오답 경로 사전 대조   → attempts(+cause), item_traps
--  2 계단 층  쌍둥이 STEP 0 숫자 · 1 경계 · 2 뒤집기 · 3 결합 중 어느 단에서 멈추나 → attempts × items.twin_step
--  3 연결 층  틀린 유형의 선수 유형을 거슬러 올라감                         → type_links
--  4 시간 층  회복 속도 · 다시 틀리는 간격 · 학기 사이 비교                  → attempts.created_at, student_mistakes.term
--  5 사람 층  선생님 관찰. 가장 위에 놓인다                                  → mistake_notes(layer)
-- 여러 번 실행해도 안전합니다. 2026-12_platform_item_solutions.sql 뒤에 실행합니다.
--
-- 원칙(원장 12-12)
--  · 원인은 판정이 아니라 가설이다. 한 번의 오답 값은 후보일 뿐이고,
--    같은 원인이 다른 문항에서 되풀이될 때만 확신이 오른다. 같은 함정을 피해 맞히면 확신은 내려간다.
--  · 사전에 없는 값은 지어내지 않고 미상으로 둔다.
--  · 선생님이 수업에서 본 것이 시스템의 가설보다 앞선다.

-- ───────── 원인 이름표: 유형마다 대표 실수 ─────────
create table if not exists public.type_causes (
  code text not null references public.types (code) on delete cascade,
  key text not null,                         -- 'pm' (유형 안에서만 고유)
  name text not null,                        -- 'a−b=±√… 에서 한쪽 부호만 씀'
  family text not null default '',           -- 부호 · 계수 · 공식 · 조건 · 읽기 · 계산 · 구조
  primary key (code, key)
);

-- ───────── 오답 경로 사전: 문항마다 그 실수를 하면 나오는 값 ─────────
-- value 는 학생이 낼 꼴(객관식은 ①~⑤). 정답과 같은 값은 넣지 않는다.
create table if not exists public.item_traps (
  item_id uuid not null references public.items (id) on delete cascade,
  value text not null,
  cause text not null,                       -- type_causes.key (문항의 parah_code 안에서)
  how text not null default '',              -- 그 값이 나오는 길 한 줄(선생님용)
  primary key (item_id, value, cause)
);
create index if not exists item_traps_cause_idx on public.item_traps (cause);

-- 시도 한 줄에 붙는 원인 후보
--   null = 아직 읽지 않음 · '' = 미상 · 'g:sign' 같은 관찰 · 그 밖 = type_causes.key (여럿이면 | 로)
alter table public.attempts add column if not exists cause text;
create index if not exists attempts_cause_idx on public.attempts (student_id, verdict) where verdict = 'wrong';

-- ───────── 선생님 관찰: 시스템 가설보다 앞선다 ─────────
create table if not exists public.mistake_notes (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  layer smallint not null default 1 check (layer between 1 and 4), -- 어느 층의 가설에 대한 관찰인가
  attempt_id bigint references public.attempts (id) on delete set null, -- 문항 층: 그 답 한 줄
  step smallint check (step between 0 and 3),  -- 계단 층: 그 단
  code text not null default '',             -- 유형(비우면 학생 전체에 대한 관찰)
  cause text not null default '',            -- 원인 key(비우면 그 유형 전체)
  read text not null check (read in ('agree', 'rush', 'concept', 'misread', 'other')),
  -- agree 가설이 맞음 · rush 아는데 서두름 · concept 개념이 비어 있음 · misread 문제를 잘못 읽음 · other 다른 까닭
  memo text not null default '',
  created_by uuid references public.profiles (id) on delete set null
);
create index if not exists mistake_notes_student_idx on public.mistake_notes (student_id, created_at desc);

-- ───────── 연결 층: 유형의 선수 유형 ─────────
create table if not exists public.type_links (
  code text not null references public.types (code) on delete cascade,
  needs text not null references public.types (code) on delete cascade,  -- code 를 풀려면 먼저 서 있어야 하는 유형
  why text not null default '',
  primary key (code, needs),
  check (code <> needs)
);

alter table public.type_links enable row level security;
drop policy if exists "signed in read type_links" on public.type_links;
create policy "signed in read type_links" on public.type_links for select to authenticated using (true);

alter table public.type_causes enable row level security;
alter table public.item_traps enable row level security;
alter table public.mistake_notes enable row level security;

drop policy if exists "signed in read type_causes" on public.type_causes;
create policy "signed in read type_causes" on public.type_causes for select to authenticated using (true);
-- item_traps: 정책 없음 = 서버(서비스 키)만 읽는다(정답 근처의 값이라 학생 기기로 보내지 않는다).
drop policy if exists "staff read mistake_notes" on public.mistake_notes;
create policy "staff read mistake_notes" on public.mistake_notes for select to authenticated using (public.is_staff());

-- ───────── 보관용 보기: 학생 × 유형 × 원인 × 날짜, 학기로 묶음 ─────────
-- 학기: 3~8월 = 1학기, 9~2월 = 2학기(1·2월은 앞 해의 2학기). 월간 보고서가 이 보기를 읽는다.
create or replace view public.student_mistakes with (security_invoker = on) as
select
  a.id as attempt_id,
  a.student_id,
  a.created_at,
  (a.created_at at time zone 'Asia/Seoul')::date as day,
  case
    when extract(month from a.created_at at time zone 'Asia/Seoul') between 3 and 8
      then extract(year from a.created_at at time zone 'Asia/Seoul')::int || '-1'
    when extract(month from a.created_at at time zone 'Asia/Seoul') >= 9
      then extract(year from a.created_at at time zone 'Asia/Seoul')::int || '-2'
    else (extract(year from a.created_at at time zone 'Asia/Seoul')::int - 1) || '-2'
  end as term,
  i.parah_code as code,
  a.item_id,
  a.submitted,
  a.cause,
  c.name as cause_name
from public.attempts a
join public.items i on i.id = a.item_id
left join public.type_causes c on c.code = i.parah_code and c.key = split_part(coalesce(a.cause, ''), '|', 1)
where a.verdict = 'wrong';
