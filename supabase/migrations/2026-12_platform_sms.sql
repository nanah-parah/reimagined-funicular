-- 학부모 출결 문자(원장 12-16). 여러 번 실행해도 안전.
-- 자동으로 나가는 문자는 출결(등원·하원 시각)뿐이다. 숙제·성적표는 앱이 문자를 쓰지 않는다.
-- 두 표 모두 읽기·쓰기 정책이 없다. 서버(서비스 키)만 읽고 쓴다.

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
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  error text not null default '',
  message_id text not null default '',
  sent_by uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now(),
  unique (student_id, day, kind, to_phone)
);
create index if not exists sms_log_day_idx on public.sms_log (day);
alter table public.sms_log enable row level security;

-- 확인: 아래 두 줄이 나오면 됩니다.
select key, value from public.app_settings where key = 'sms_attendance';
select count(*) as sms_log_rows from public.sms_log;
