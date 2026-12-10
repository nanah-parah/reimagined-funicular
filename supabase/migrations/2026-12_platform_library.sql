-- 파라 플랫폼 · 4단계 서재 — 풀이 영상과 '이 문제 설명해 주세요' 요청
-- 실행 순서: 2026-12_platform_classes_worksheets.sql 다음. 두 번 실행해도 된다.
-- 학생은 이 표를 직접 읽지 않는다. 서버가 '답을 놓은 뒤에만' 같은 조건을 확인하고 보여 준다.

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  item_id uuid not null references public.items (id) on delete cascade,
  url text not null,                         -- 유튜브(일부 공개)나 드라이브 링크
  seconds int,                               -- 길이
  page text not null default '',             -- 교재 쪽 p.86
  note text not null default ''
);
create index if not exists videos_item_idx on public.videos (item_id);

create table if not exists public.video_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  item_id uuid not null references public.items (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  done_at timestamptz,                       -- 영상이 올라오면 채운다
  unique (item_id, student_id)
);

alter table public.videos enable row level security;
alter table public.video_requests enable row level security;

drop policy if exists "staff read videos" on public.videos;
create policy "staff read videos" on public.videos for select to authenticated using (public.is_staff());

drop policy if exists "self or staff read video requests" on public.video_requests;
create policy "self or staff read video requests" on public.video_requests
  for select to authenticated using (student_id = auth.uid() or public.is_staff());
