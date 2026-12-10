-- 파라 플랫폼 · 6단계 학습 보고서 — 숫자(장부)는 앱이, 글은 원장이. 원장이 확인한 뒤에만 나간다.
-- 실행 순서: 2026-12_platform_grading.sql 다음. 두 번 실행해도 된다.

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'monthly' check (kind in ('monthly', 'exam', 'disposition', 'position')),
  period text not null,                     -- 2026-12
  reader text not null default 'parent' check (reader in ('parent', 'student', 'both')),
  ledger jsonb not null default '{}'::jsonb,
  body text not null default '',            -- 문단은 빈 줄로 나눈다
  memo text not null default '',            -- 원장 메모 — 보고서에 실리지 않음
  status text not null default 'draft' check (status in ('draft', 'sent')),
  token text unique,                        -- 학부모 링크 /r/<token>
  sent_at timestamptz,
  sent_via text not null default '',        -- 문자 링크 · 카톡 이미지
  unique (student_id, kind, period)
);
create index if not exists reports_period_idx on public.reports (kind, period);

alter table public.reports enable row level security;
drop policy if exists "staff read reports" on public.reports;
create policy "staff read reports" on public.reports for select to authenticated using (public.is_staff());
