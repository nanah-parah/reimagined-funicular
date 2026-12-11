-- 첫 로그인 때 비밀번호 바꾸기(12-11 운영 전 점검). 여러 번 실행해도 안전.
--   학원이 준 첫 비밀번호(생년월일 여섯 자리)는 누구나 짐작할 수 있다.
--   password_set_at 이 비어 있으면 아직 첫 비밀번호 — 학생·선생님은 들어오자마자 바꾸는 화면으로 간다.
--   원장(이메일로 들어오는 계정)은 해당 없음. 관리 화면의 「비밀번호 처음으로」는 이 칸을 다시 비운다.

alter table public.profiles add column if not exists password_set_at timestamptz;
