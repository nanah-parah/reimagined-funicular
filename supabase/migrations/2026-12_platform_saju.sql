-- 학생 성향 참고용 사주(원장 12-16). 원장만 읽고 쓴다.
-- 사주 글자는 저장하지 않는다. 화면을 열 때 생년월일(student_details.birth)로 다시 셈한다.
-- consent_on: 상담에서 '개인 학습성향 판단자료로 쓴다'는 구두 동의를 받은 날. 비면 그 학생의 사주는 어디에도 보이지 않는다.
-- birth_date: 원장 본인만. 화면에서는 고치지 않고 SQL 로만 넣는다(학생은 student_details.birth 여섯 자리를 쓴다).
-- birth_time: 태어난 시각. 모르면 비워 두고 시주 없이 본다.
-- 계정을 완전히 지우면(profiles 삭제) 함께 지워진다.
create table if not exists public.saju_notes (
  person_id uuid primary key references public.profiles(id) on delete cascade,
  consent_on date,
  birth_date date,
  birth_time time,
  updated_at timestamptz not null default now()
);

alter table public.saju_notes enable row level security;
revoke all on public.saju_notes from anon;
revoke all on public.saju_notes from authenticated;
grant select, insert, update, delete on public.saju_notes to authenticated;

drop policy if exists "director only saju" on public.saju_notes;
create policy "director only saju" on public.saju_notes
  for all using (public.is_director()) with check (public.is_director());
