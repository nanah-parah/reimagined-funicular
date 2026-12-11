-- 교재 쪽 번호(학습지 만들기에서 쪽 → 번호로 고르기). 비어 있으면 단원·STEP으로 묶는다. 여러 번 실행해도 안전.
alter table public.items add column if not exists page integer;
create index if not exists items_textbook_page_idx on public.items (textbook_id, page);
grant select (page) on public.items to authenticated;
