// 오답 다시 풀기 — 두 번 놓친 문항의 유형마다 계단 하나.
// ORIGIN(틀린 문항) → STEP 0 숫자 → STEP 1 경계 → STEP 2 뒤집기 (→ STEP 3 결합, 있으면)
// 계단은 유형(parah 코드) 단위다. 같은 유형을 여러 번 놓쳐도 계단은 하나이고, 가장 최근 문항이 ORIGIN 이 된다.
import type { Verdict } from "./grading";
import { itemState, type ItemState } from "./progress";

export const STEP_NAME = ["숫자", "경계", "뒤집기", "결합"] as const;
export const STEP_NOTE = ["구조는 같고 수만 바뀐다", "조건의 끝에 선다", "결과에서 출발한다", "다른 유형과 묶인다"] as const;

export type Twin = { id: string; code: string; step: number; twin_of: string | null; traps?: string[] }; // traps: 이 쌍둥이에 든 함정(원인 key)
export type Origin = { id: string; code: string; at: string }; // at: 마지막 시도 시각

export type Rung = {
  step: number;
  twin: Twin | null; // null: 이 단계 쌍둥이가 아직 없음
  state: ItemState;
  open: boolean; // 앞 단계를 모두 맞혀 지금 풀 수 있는가
};

export type Ladder = {
  code: string;
  origin: Origin;
  others: number; // 같은 유형에서 더 놓친 문항 수
  rungs: Rung[];
  stage: number; // 지금 단계의 자리(rungs 의 index). rungs.length 면 다 오름.
  status: "climbing" | "rebuilt" | "stuck" | "no-seed";
};

// 학생의 시도 기록에서 두 번 놓친 문항(ORIGIN 후보)을 유형별로 모은다. 쌍둥이 자신은 빼고 센다.
export function wrongOrigins(
  attempts: { item_id: string; code: string; verdict: Verdict; created_at: string; twin_step: number | null }[]
): Map<string, Origin[]> {
  const by = new Map<string, { code: string; v: Verdict[]; at: string; twin: boolean }>();
  for (const a of attempts) {
    const e = by.get(a.item_id) ?? { code: a.code, v: [], at: a.created_at, twin: a.twin_step !== null };
    e.v.push(a.verdict);
    if (a.created_at > e.at) e.at = a.created_at;
    by.set(a.item_id, e);
  }
  const out = new Map<string, Origin[]>();
  for (const [id, e] of by) {
    if (e.twin || !e.code) continue;
    if (itemState(e.v).state !== "wrong") continue;
    out.set(e.code, [...(out.get(e.code) ?? []), { id, code: e.code, at: e.at }]);
  }
  for (const list of out.values()) list.sort((a, b) => (a.at < b.at ? 1 : -1));
  return out;
}

// 한 단계에 놓을 쌍둥이를 고른다. ORIGIN 에서 읽힌 원인 후보의 함정이 든 것이 먼저(같은 함정을 피해 가는 연습),
// 그다음 이 ORIGIN 을 씨앗으로 만든 것, 그다음 같은 유형.
// 맞힌 것이 있으면 그것, 아직 풀 수 있는 것이 있으면 그것, 모두 놓쳤으면 마지막 것(막힘).
function pick(cands: Twin[], originId: string, stateOf: (id: string) => ItemState, cause = ""): Twin | null {
  if (cands.length === 0) return null;
  const has = (t: Twin) => Number(!!cause && !cause.startsWith("g:") && (t.traps ?? []).includes(cause));
  const sorted = [...cands].sort((a, b) => has(b) - has(a) || Number(b.twin_of === originId) - Number(a.twin_of === originId) || a.id.localeCompare(b.id));
  return (
    sorted.find((t) => stateOf(t.id) === "correct") ??
    sorted.find((t) => stateOf(t.id) !== "wrong") ??
    sorted[sorted.length - 1]
  );
}

export function buildLadder(
  code: string,
  origins: Origin[],
  twins: Twin[],
  verdictsOf: (itemId: string) => Verdict[],
  cause = "" // ORIGIN 의 마지막 오답에서 읽힌 원인 후보(첫째 key)
): Ladder {
  const origin = origins[0];
  const mine = twins.filter((t) => t.code === code);
  // 단 수는 그 유형 은행에 있는 STEP 만큼: 기초 2단(0·1), 일반 3단(0·1·2), 고난도 4단(+3)
  const has = new Set(mine.map((t) => t.step));
  const steps = mine.length === 0 ? [0, 1, 2] : [0, 1, 2, 3].filter((s) => s < 2 || has.has(s));
  const stateOf = (id: string) => itemState(verdictsOf(id)).state;
  let open = true;
  const rungs: Rung[] = steps.map((step) => {
    const twin = pick(mine.filter((t) => t.step === step), origin.id, stateOf, cause);
    const state: ItemState = twin ? stateOf(twin.id) : "open";
    const rung = { step, twin, state, open };
    if (state !== "correct") open = false;
    return rung;
  });
  const stage = rungs.findIndex((r) => r.state !== "correct");
  const at = stage === -1 ? rungs.length : stage;
  let status: Ladder["status"] = "climbing";
  if (mine.length === 0) status = "no-seed";
  else if (at === rungs.length) status = "rebuilt";
  else if (!rungs[at].twin || rungs[at].state === "wrong") status = "stuck";
  return { code, origin, others: origins.length - 1, rungs, stage: at, status };
}

// 지금 단계에서 답을 놓을 수 있는 쌍둥이
export function currentTwin(l: Ladder): Twin | null {
  if (l.status !== "climbing") return null;
  const r = l.rungs[l.stage];
  return r && r.open && (r.state === "open" || r.state === "retry") ? r.twin : null;
}
