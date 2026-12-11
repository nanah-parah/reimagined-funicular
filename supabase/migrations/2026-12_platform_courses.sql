-- 과정으로 나누기(12-11 원장 승인). 여러 번 실행해도 안전.
--   책은 textbooks.subject 에 과정 이름이 이미 있다(공통수학1).
--   유형 체계에도 과정을 붙인다. 지금 있는 유형(P1–P4, PS)은 모두 공통수학1.
--   과정 이름: 중1-1 … 중3-2, 공통수학1, 공통수학2, 대수, 미적분Ⅰ, 확률과 통계, 미적분Ⅱ, 기하

alter table public.types add column if not exists course text not null default '공통수학1';
create index if not exists types_course_idx on public.types (course);
create index if not exists textbooks_subject_idx on public.textbooks (subject);
