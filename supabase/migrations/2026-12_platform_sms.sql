-- 학부모 출결 문자(원장 12-16). 여러 번 실행해도 안전.
-- 자동으로 나가는 문자는 출결(등원·하원 시각)뿐이다. 숙제·성적표는 앱이 문자를 쓰지 않는다.
-- 두 표 모두 읽기·쓰기 정책이 없다. 서버(서비스 키)와 아래 중계 함수만 읽고 쓴다.
--
-- 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 등록한 고정 공인 IP 에서만 받는다.
-- 그래서 앱은 문자를 '대기'로 쌓기만 하고, 학원 컴퓨터(그 IP)의 중계 프로그램이 몇 초마다
-- sms_relay_claim 으로 가져가 솔라피로 보낸 뒤 sms_relay_done 으로 결과를 적는다.
-- 학원 컴퓨터가 꺼져 있던 동안 쌓인 것은 10분이 지나면 보내지 않고 실패로 둔다(늦은 문자 막기).

-- 켜고 끄기 같은 학원 설정 한 줄씩. 'sms_attendance' = {"on": true|false}
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;

-- 처음에는 꺼 둔다. 원장이 출결 화면에서 시험 문자를 받아 본 뒤 직접 켠다.
insert into public.app_settings (key, value) values ('sms_attendance', '{"on": false}'::jsonb)
on conflict (key) do nothing;

-- 보낸 문자 한 통에 한 줄. 같은 학생·같은 날·같은 종류(등원/하원)·같은 번호는 한 번만 나간다.
-- 등원을 두 번 눌러도, 시각을 고쳐도 문자는 다시 나가지 않는다.
create table if not exists public.sms_log (
  id bigint generated always as identity primary key,
  student_id uuid references public.profiles (id) on delete cascade, -- 시험 문자는 비움
  day date not null,
  kind text not null check (kind in ('in', 'out', 'test')),
  to_phone text not null,
  body text not null default '',
  status text not null default 'queued',
  error text not null default '',
  message_id text not null default '',
  sent_by uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now(),
  unique (student_id, day, kind, to_phone)
);
create index if not exists sms_log_day_idx on public.sms_log (day);
create index if not exists sms_log_queued_idx on public.sms_log (id) where status in ('queued', 'sending');
alter table public.sms_log enable row level security;
alter table public.sms_log drop constraint if exists sms_log_status_check;
alter table public.sms_log add constraint sms_log_status_check check (status in ('queued', 'sending', 'sent', 'failed'));
alter table public.sms_log alter column status set default 'queued';

-- 중계 열쇠(무작위). 원장 출결 화면의 '학원 컴퓨터 설정 파일' 내려받기에 들어간다. 이미 있으면 바꾸지 않는다.
insert into public.app_settings (key, value) values ('sms_relay', jsonb_build_object('token', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')))
on conflict (key) do nothing;

-- 오래된 대기·보내는 중을 실패로(학원 컴퓨터가 꺼져 있었거나 끝맺지 못함)
create or replace function public.sms_expire()
returns void
language sql security definer set search_path = public
as $$
  update public.sms_log set status = 'failed', error = '학원 중계 컴퓨터가 꺼져 있어 보내지 않음'
   where status = 'queued' and at < now() - interval '10 minutes';
  update public.sms_log set status = 'failed', error = '중계가 끝맺지 못함'
   where status = 'sending' and at < now() - interval '5 minutes';
$$;

-- 학원 맥의 중계 프로그램이 공개 키로 부르는 함수 둘. 중계 열쇠가 맞을 때만 대기 문자를 내주고 결과를 받는다.
drop function if exists public.sms_relay_claim(text, int);
create or replace function public.sms_relay_claim(p_token text, p_limit int default 20, p_ip text default '')
returns table (id bigint, to_phone text, body text)
language plpgsql security definer set search_path = public
as $$
begin
  if p_token is null or not exists (
    select 1 from public.app_settings where key = 'sms_relay' and value->>'token' = p_token
  ) then
    raise exception 'relay token' using errcode = '28000';
  end if;
  update public.app_settings
     set value = value || jsonb_build_object('seen_at', now())
                 || case when coalesce(p_ip, '') <> '' then jsonb_build_object('ip', left(p_ip, 45)) else '{}'::jsonb end,
         updated_at = now()
   where key = 'sms_relay';
  perform public.sms_expire();
  return query
    update public.sms_log s
       set status = 'sending', at = now()
     where s.id in (
       select q.id from public.sms_log q
        where q.status = 'queued'
        order by q.id
        limit greatest(1, least(coalesce(p_limit, 20), 100))
        for update skip locked
     )
    returning s.id, s.to_phone, s.body;
end;
$$;

create or replace function public.sms_relay_done(p_token text, p_id bigint, p_ok boolean, p_message_id text default '', p_error text default '')
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_token is null or not exists (
    select 1 from public.app_settings where key = 'sms_relay' and value->>'token' = p_token
  ) then
    raise exception 'relay token' using errcode = '28000';
  end if;
  update public.sms_log
     set status = case when p_ok then 'sent' else 'failed' end,
         message_id = coalesce(p_message_id, ''),
         error = left(coalesce(p_error, ''), 200),
         at = now()
   where id = p_id and status = 'sending';
end;
$$;

revoke all on function public.sms_expire() from public, anon, authenticated;
grant execute on function public.sms_relay_claim(text, int, text) to anon, authenticated;
grant execute on function public.sms_relay_done(text, bigint, boolean, text, text) to anon, authenticated;

-- 확인: 아래 세 줄이 나오면 됩니다.
select key, value->>'on' as on from public.app_settings where key = 'sms_attendance';
select key, (value ? 'token') as has_token from public.app_settings where key = 'sms_relay';
select count(*) as sms_log_rows from public.sms_log;
