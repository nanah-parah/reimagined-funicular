-- 학습지에 적는 날짜(헤더의 date 칸). 비어 있으면 적지 않는다. 여러 번 실행해도 안전.
alter table public.worksheets add column if not exists sheet_date date;
