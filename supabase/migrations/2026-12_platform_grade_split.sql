-- 학년과 학교를 나눈다(원장 12-16). 학년은 이제 초4~고3 중에서 고른다.
-- 예전에 학년 칸에 '고1 만수고', '중 2', '고2학년'처럼 적힌 글을 '고1' + 학교 '만수고'로 옮긴다.
-- 학교 칸에 이미 글이 있으면 학교는 그대로 둔다. 여러 번 돌려도 같다.
update public.student_details
set
  school = case
    when coalesce(school, '') = '' then trim(regexp_replace(grade, '^(초|중|고)\s*([1-6])\s*(학년)?\s*[·,/]?\s*', ''))
    else school
  end,
  grade = regexp_replace(grade, '^(초|중|고)\s*([1-6]).*$', '\1\2')
where grade ~ '^(초\s*[4-6]|중\s*[1-3]|고\s*[1-3])'
  and grade !~ '^(초[4-6]|중[1-3]|고[1-3])$';

-- 확인: 목록(초4~고3) 밖에 남은 학년. 비어 있으면 끝입니다.
select p.name, d.grade, d.school
from public.student_details d join public.profiles p on p.id = d.student_id
where d.grade <> '' and d.grade !~ '^(초[4-6]|중[1-3]|고[1-3])$';
