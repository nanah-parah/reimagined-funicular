-- 학생용 해설과 선생님용 해설(12-11 원장 요청). 여러 번 실행해도 안전.
--   문항 하나에 한 줄: student(학생용) · teacher(선생님용). 쌍둥이 은행 시드와 같은 형식.
--   글: 한국어 + $수식$(KaTeX), 줄바꿈 \n, 빈 줄은 새 문단, 머리는 **착안** **풀이 ①** 같은 굵은 낱말.
--   학생은 이 표를 직접 읽지 못한다. 서버가 서비스 키로 꺼내, 그 학생의 그 문항이 끝난 뒤에만(맞혔거나 두 번 틀려 넘김) student 칸을 보낸다.
--   teacher 칸은 선생님 화면에서만. 시중교재 문항에는 우리가 쓴 해설만 넣는다.

create table if not exists public.item_solutions (
  item_id uuid primary key references public.items (id) on delete cascade,
  student text not null default '',
  teacher text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.item_solutions enable row level security;
drop policy if exists "staff read solutions" on public.item_solutions;
create policy "staff read solutions" on public.item_solutions
  for select to authenticated using (public.is_staff());
