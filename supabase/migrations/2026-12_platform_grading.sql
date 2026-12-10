-- 파라 플랫폼 · 5단계 서술형 채점함 — 풀이 사진, 단계 점수, 오답 경로, 한 줄 남기기
-- 실행 순서: 2026-12_platform_library.sql 다음. 두 번 실행해도 된다.

alter table public.attempts add column if not exists photo_path text;               -- answer-photos 버킷 안의 경로
alter table public.attempts add column if not exists step_scores text not null default '';  -- 4·2·0
alter table public.attempts add column if not exists score numeric;
alter table public.attempts add column if not exists wrong_path text not null default '';   -- 어디서 틀렸나
alter table public.attempts add column if not exists comment text not null default '';      -- 학생에게 남기는 한 줄

-- 풀이 사진 보관함(비공개). 올리기·읽기는 서버만 한다 — 선생님 화면에는 잠깐 열리는 주소로 보인다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('answer-photos', 'answer-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
