-- 운영 전 점검(12-11) — 색인과 정답 새는 칸 막기. 여러 번 실행해도 안전.
-- 실행 순서: 다른 플랫폼 마이그레이션(합본) 다음. 표나 데이터를 바꾸지 않고, 색인과 읽기 권한만 손본다.
--
-- 1. 색인 — 학생이 늘어도 화면이 느려지지 않게, 자주 찾는 칸에 색인을 둔다.
-- 2. items 의 memo·director_check 칸은 학생 로그인으로 읽지 못하게 한다.
--    이 두 칸에는 검산 메모(예: "· z=3+i", "빠른답 ②는 오류 — ③")가 들어 있어, 정답이 비친다.
--    앱은 이 두 칸을 서비스 키(서버)로만 읽으므로 화면은 그대로다.
--    ※ 앞으로 items 에 칸을 더하고 그 칸을 '로그인한 사람의 클라이언트'로 읽어야 하면,
--      아래 grant 줄에 그 칸을 함께 적는다(적지 않으면 그 칸은 서버만 읽는다).

-- ───────── 1. 색인 ─────────
-- 풀이 기록: 한 학생의 한 문항(답 놓기·회독·해설 열기가 매번 찾는다)
create index if not exists attempts_student_item_idx on public.attempts (student_id, item_id, round);
-- 풀이 기록: 문항 쪽에서(채점함·문항 지울 때)
create index if not exists attempts_item_idx on public.attempts (item_id);
-- 채점함: 선생님 확인을 기다리는 것을 오래된 순으로
create index if not exists attempts_pending_at_idx on public.attempts (created_at) where verdict = 'pending';

-- 반 → 학생(반 화면, 강사 범위 RLS, 학생 목록)
create index if not exists student_details_class_idx on public.student_details (class_id);
-- 선생님 → 반(내 반, 강사 범위 RLS)
create index if not exists classes_teacher_idx on public.classes (teacher_id);
create index if not exists classes_co_teacher_idx on public.classes (co_teacher_id);

-- 과제: 교재 쪽에서, 그리고 학생 「오늘」의 순서
create index if not exists assignments_textbook_idx on public.assignments (textbook_id);
create index if not exists assignments_due_idx on public.assignments (due_on, created_at desc);

-- 문항: 서재에서 교재에 찍힌 번호로 찾기, 쌍둥이의 씨앗
create index if not exists items_book_no_idx on public.items (textbook_id, book_no);
create index if not exists items_twin_of_idx on public.items (twin_of) where twin_of is not null;

-- 학습지 안의 문항(문항을 지울 때 학습지 쪽을 찾는다)
create index if not exists worksheet_items_item_idx on public.worksheet_items (item_id);

-- 출제: 교재 쪽에서
create index if not exists book_issues_textbook_idx on public.book_issues (textbook_id);

-- 서재 요청: 한 학생의 최근 요청
create index if not exists video_requests_student_idx on public.video_requests (student_id, created_at desc);

-- ───────── 2. 문항 표: 검산 메모 칸은 서버만 ─────────
revoke select on public.items from anon, authenticated;
grant select (
  id, textbook_id, seq, book_no, item_code, source_type, parah_code,
  answer_kind, step_points, twin_step, twin_of, part
) on public.items to authenticated;

-- 통계를 새로 모아 새 색인을 바로 쓰게 한다
analyze public.attempts;
analyze public.items;
analyze public.assignments;
analyze public.student_details;
