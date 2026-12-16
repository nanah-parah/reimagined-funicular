-- 학원 등록일(원장 요청 12-16). 비어 있으면 화면은 계정을 만든 날을 보인다.
-- 앱보다 먼저 다니던 학생은 관리 › 원생 › 정보 수정에서 실제 등록일을 적는다.
alter table public.student_details
  add column if not exists enrolled_on date;
