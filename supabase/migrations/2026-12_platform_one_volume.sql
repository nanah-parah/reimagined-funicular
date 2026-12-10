-- 단원별로 나뉜 교재를 한 권으로 합친다(12-11 원장 요청). 여러 번 실행해도 안전.
--   마플시너지 · Ⅰ 다항식 / Ⅱ … / Ⅳ  →  마플시너지 · 공통수학1 한 권
--   단원 이름은 문항(items.part)으로 내려가고, 교재 줄은 part = '전권' 하나만 남는다.
--   번호(seq)는 이미 책 전체에서 이어지므로(0001–1883) 그대로 둔다.
--   출제·숙제도 새 한 권으로 옮긴다. 같은 학생이 같은 회차로 두 단원을 받았으면 출제 하나로 모은다.

alter table public.items add column if not exists part text not null default '';

do $$
declare
  g record;
  target uuid;
  old record;
  iss record;
  keep uuid;
begin
  for g in
    select title, subject, kind
    from public.textbooks
    group by title, subject, kind
    having count(*) filter (where part not in ('', '전권')) > 0
  loop
    -- 한 권이 될 줄
    insert into public.textbooks (title, subject, part, kind, layer)
    select g.title, g.subject, '전권', g.kind, max(layer)
    from public.textbooks where title = g.title and subject = g.subject and kind = g.kind
    on conflict (title, subject, part) do nothing;
    select id into target from public.textbooks where title = g.title and subject = g.subject and part = '전권';

    for old in
      select id, part from public.textbooks
      where title = g.title and subject = g.subject and kind = g.kind and id <> target
    loop
      update public.items set part = case when part = '' then old.part else part end, textbook_id = target
      where textbook_id = old.id;

      for iss in select * from public.book_issues where textbook_id = old.id loop
        select id into keep from public.book_issues
        where student_id = iss.student_id and textbook_id = target and round = iss.round;
        if keep is null then
          update public.book_issues set textbook_id = target where id = iss.id;
        else
          update public.assignments set issue_id = keep where issue_id = iss.id;
          delete from public.book_issues where id = iss.id;
        end if;
      end loop;

      update public.assignments set textbook_id = target where textbook_id = old.id;
      delete from public.textbooks where id = old.id;
    end loop;
  end loop;
end $$;

-- ELICIT 는 처음부터 한 권이었다. 단원 이름(01 다항식 …)은 memo 앞머리에 있다.
update public.items i set part = split_part(i.memo, ' · ', 1)
from public.textbooks b
where b.id = i.textbook_id and b.title = 'ELICIT' and b.part = '전권' and i.part = '' and i.twin_step is null;

create index if not exists items_book_part_idx on public.items (textbook_id, part);
