-- 학습지 기본형 나눔: 6분할(2단×3행) 또는 4분할(2단×2행). 여러 번 실행해도 안전.
alter table public.worksheets add column if not exists split smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'worksheets_split_check') then
    alter table public.worksheets add constraint worksheets_split_check check (split is null or split in (4, 6));
  end if;
end $$;
