-- 학생 본인 휴대폰 번호. 보호자 연락처(guardians)와 따로 둔다.
-- 읽기는 student_details 의 기존 정책을 따른다(본인과 학원 사람). 쓰기는 서버만.
alter table public.student_details
  add column if not exists phone text not null default '';
