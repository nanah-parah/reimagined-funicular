-- ───────── Claude 1차 채점 (12-11) ─────────
-- 서술형 학습지의 풀이 사진을 Claude가 먼저 읽고 남기는 제안. 선생님 채점함에서만 보인다.
-- 학생 로그인으로는 읽을 수 없다: 정책을 두지 않고 권한도 거둔다(서버의 서비스 키만 읽고 쓴다).
-- 학생에게 보이는 판정은 선생님이 채점 완료를 누를 때 attempts 에 적힌다.
create table if not exists public.essay_ai (
  attempt_id bigint primary key references public.attempts (id) on delete cascade,
  status text not null default 'done' check (status in ('done', 'off', 'failed', 'refused')),
  verdict text check (verdict in ('correct', 'wrong', 'unsure')),
  step_scores text not null default '',   -- 단계 점수 4·2·0
  score numeric,
  read_answer text not null default '',   -- 사진에서 읽은 최종 답
  note text not null default '',          -- 선생님께 드리는 근거(어느 줄에서 어긋났는지)
  model text not null default '',
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);
alter table public.essay_ai enable row level security;
revoke all on public.essay_ai from anon, authenticated;
