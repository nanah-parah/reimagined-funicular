-- 파라 플랫폼 · 7단계 강사 범위 — 강사는 맡은 반(담당·함께 보는 반)의 학생만 본다. 학부모 연락처는 원장·부원장만.
-- 앱 화면은 이미 서버에서 걸러 보여 주고, 이 파일은 같은 선을 데이터베이스에도 긋는다(로그인한 강사가 직접 조회해도 넘지 못하게).
-- 실행 순서: 2026-12_platform_reports.sql 다음. 두 번 실행해도 된다.

create or replace function public.is_lead()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.my_role() in ('director', 'vice'), false);
$$;

-- 이 학생을 볼 수 있는가: 원장·부원장은 모두, 강사는 맡은 반 학생만
create or replace function public.sees_student(sid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_lead() or (
    coalesce(public.my_role() = 'teacher', false) and exists (
      select 1 from public.student_details d
      join public.classes c on c.id = d.class_id
      where d.student_id = sid and (c.teacher_id = auth.uid() or c.co_teacher_id = auth.uid())
    )
  );
$$;

-- 이 반을 볼 수 있는가
create or replace function public.sees_class(cid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_lead() or exists (
    select 1 from public.classes c where c.id = cid and (c.teacher_id = auth.uid() or c.co_teacher_id = auth.uid())
  );
$$;

-- 사람: 자기 자신, 학원 선생님들(이름), 그리고 볼 수 있는 학생
drop policy if exists "self or staff read profiles" on public.profiles;
create policy "self or staff read profiles" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or (public.is_staff() and role in ('director', 'vice', 'teacher'))
    or (role = 'student' and public.sees_student(id))
  );

drop policy if exists "self or staff read student details" on public.student_details;
create policy "self or staff read student details" on public.student_details
  for select to authenticated
  using (student_id = auth.uid() or public.sees_student(student_id));

-- 학부모 연락처: 원장·부원장만
drop policy if exists "staff read guardians" on public.guardians;
create policy "staff read guardians" on public.guardians
  for select to authenticated
  using (public.is_lead());

drop policy if exists "staff read classes" on public.classes;
create policy "staff read classes" on public.classes
  for select to authenticated
  using (public.sees_class(id));

drop policy if exists "self or staff read attempts" on public.attempts;
create policy "self or staff read attempts" on public.attempts
  for select to authenticated
  using (student_id = auth.uid() or public.sees_student(student_id));

drop policy if exists "own or staff read assignments" on public.assignments;
create policy "own or staff read assignments" on public.assignments
  for select to authenticated
  using (
    public.is_lead()
    or student_id = auth.uid()
    or class_id = (select class_id from public.student_details where student_id = auth.uid())
    or (class_id is not null and public.sees_class(class_id))
    or (student_id is not null and public.sees_student(student_id))
  );

drop policy if exists "self or staff read video requests" on public.video_requests;
create policy "self or staff read video requests" on public.video_requests
  for select to authenticated
  using (student_id = auth.uid() or public.sees_student(student_id));

drop policy if exists "staff read reports" on public.reports;
create policy "staff read reports" on public.reports
  for select to authenticated
  using (public.is_lead());
