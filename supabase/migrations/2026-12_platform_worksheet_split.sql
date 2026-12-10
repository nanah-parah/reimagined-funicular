-- 학습지 기본형 나눔: 6분할(2단×3행) 또는 4분할(2단×2행). 여러 번 실행해도 안전.
alter table public.worksheets add column if not exists split smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'worksheets_split_check') then
    alter table public.worksheets add constraint worksheets_split_check check (split is null or split in (4, 6));
  end if;
end $$;

-- 기본형 머리: 'exam' 이면 원래 파라수학 기출 시험지 머리(v5). 비어 있으면 학습지 띠형.
alter table public.worksheets add column if not exists head text;
alter table public.worksheets add column if not exists spine text;
