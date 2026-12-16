-- 선생님마다 쓸 수 있는 메뉴(원장 요청 12-16). 끈 메뉴의 열쇠만 적는다. 비어 있으면 모든 메뉴를 쓴다.
-- 열쇠: students textbooks worksheets exams grading reports library attendance manage. '수업'은 첫 화면이라 끄지 않는다.
-- 읽기는 profiles 의 기존 정책(본인과 학원 사람). 쓰기는 서버(원장 화면)만.
alter table public.profiles
  add column if not exists menu_off text[] not null default '{}';
