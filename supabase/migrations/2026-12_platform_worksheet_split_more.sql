-- 학습지 나눔 넓히기(원장 12-15): 템플릿마다 나눔 — 기본형 4·6, 서술형 2·3, 연산형 4·6·9, 리빌드 2·4·6.
-- 예전 학습지(split 없음)는 그대로 둔다.
alter table public.worksheets drop constraint if exists worksheets_split_check;
alter table public.worksheets add constraint worksheets_split_check check (split is null or split in (2, 3, 4, 6, 9));
