// 오답 원인 읽기(원장 12-12) — 값으로 맞춰 보는 부분만. 서버·테스트 어디서나 쓴다.
//
// 원인은 판정이 아니라 가설이다.
//  · 한 번의 오답 값은 후보일 뿐이다(근거 1).
//  · 같은 원인이 다른 문항에서 되풀이되면 확신이 오른다(근거 2 이상).
//  · 같은 함정이 있는 문항을 피해 맞히면 반대 근거가 되어 확신이 내려간다.
//  · 사전에도, 값의 꼴(부호·일부)에도 맞지 않으면 지어내지 않고 미상('')으로 둔다.
//  · 선생님이 수업에서 본 것(mistake_notes)이 가설보다 앞선다.
import { grade, toNumber } from "./grading";
import { sameAnswer } from "./answerEq";
import { rangeHint } from "./range";

export type Trap = { value: string; cause: string; how?: string };

// 사전 없이 값의 꼴만으로 말할 수 있는 관찰. 원인이 아니라 겉모양이라 이름도 그렇게 붙인다.
export const GENERIC: Record<string, { name: string; family: string }> = {
  "g:sign": { name: "정답과 부호만 반대인 값", family: "부호" },
  "g:part": { name: "여러 답 가운데 일부만 냄", family: "조건" },
  "g:more": { name: "정답에 다른 값이 섞임", family: "조건" },
  "g:edge": { name: "범위의 끝값 포함만 다름", family: "조건" },
};

const parts = (s: string) => s.split(/[,，]|또는/).map((p) => p.trim()).filter(Boolean);

// 학생의 오답 한 줄에 원인 후보를 붙인다. 돌려주는 값: 'key' · 'key1|key2'(둘 다 같은 값) · 'g:…' · ''(미상)
export function diagnose(kind: string, answer: string, submitted: string, traps: Trap[]): string {
  const sub = submitted.trim();
  if (!sub || !answer.trim()) return "";
  const hit = [...new Set(traps.filter((t) => t.value.trim() && grade(kind, t.value, sub) === "correct" && grade(kind, answer, t.value) !== "correct").map((t) => t.cause))];
  if (hit.length) return hit.slice(0, 3).join("|");
  if (kind === "객관식") return "";
  if (kind === "범위" && rangeHint(answer, sub)) return "g:edge";
  const ap = parts(answer);
  const sp = parts(sub);
  if (ap.length > 1 || sp.length > 1) {
    const inA = sp.filter((s) => ap.some((a) => sameAnswer(a, s)));
    if (sp.length && inA.length === sp.length && sp.length < ap.length) return "g:part";
    if (ap.every((a) => sp.some((s) => sameAnswer(a, s))) && sp.length > ap.length) return "g:more";
    return "";
  }
  const a = toNumber(answer);
  const b = toNumber(sub);
  if (a !== null && b !== null) return a !== 0 && Math.abs(a + b) < 1e-9 * Math.max(1, Math.abs(a)) ? "g:sign" : "";
  if ((kind === "근호" || kind === "식") && sameAnswer(`-(${answer})`, sub) && !sameAnswer(answer, sub)) return "g:sign";
  return "";
}

export const firstCause = (c: string | null | undefined) => (c ?? "").split("|")[0] ?? "";

// ───────── 가설: 학생 × 유형 × 원인 ─────────
export type Evidence = { attempt_id: number; item_id: string; code: string; cause: string; at: string; submitted: string; where: string };
export type Counter = { item_id: string; code: string; at: string }; // 같은 함정이 있는 문항을 맞힌 기록
export type Read = "agree" | "rush" | "concept" | "misread" | "other";
export type Note = { id: number; layer: number; step: number | null; code: string; cause: string; read: Read; memo: string; at: string; by: string };

export const READ_LABEL: Record<Read, string> = {
  agree: "가설과 같게 봄",
  rush: "아는데 서두름",
  concept: "개념이 비어 있음",
  misread: "문제를 잘못 읽음",
  other: "다른 까닭",
};

export type Level = "candidate" | "repeat" | "fading";
export const LEVEL_LABEL: Record<Level, string> = { candidate: "후보", repeat: "되풀이", fading: "옅어짐" };

export type Hypothesis = {
  code: string;
  cause: string;
  evidence: Evidence[]; // 다른 문항에서 같은 원인(같은 문항을 거듭 틀린 것은 한 번)
  against: Counter[]; // 첫 근거 뒤, 같은 함정이 있는 문항을 맞힌 것
  level: Level;
  note: Note | null; // 선생님 관찰(가장 최근) — 있으면 가설보다 앞에 둔다
};

export function levelOf(nFor: number, nAgainst: number): Level {
  if (nAgainst >= nFor) return "fading";
  return nFor - nAgainst >= 2 ? "repeat" : "candidate";
}

export function hypotheses(evidence: Evidence[], counters: (Counter & { causes: string[] })[], notes: Note[]): Hypothesis[] {
  const by = new Map<string, Evidence[]>();
  for (const e of evidence) {
    for (const c of e.cause.split("|").filter(Boolean)) {
      const k = `${e.code} ${c}`;
      const list = by.get(k) ?? [];
      if (!list.some((x) => x.item_id === e.item_id)) list.push(e);
      by.set(k, list);
    }
  }
  const out: Hypothesis[] = [];
  for (const [k, ev] of by) {
    const [code, cause] = k.split(" ");
    ev.sort((a, b) => (a.at < b.at ? -1 : 1));
    const first = ev[0].at;
    const wrongItems = new Set(ev.map((e) => e.item_id));
    const against = counters.filter((c) => c.code === code && c.causes.includes(cause) && c.at > first && !wrongItems.has(c.item_id));
    const uniq = [...new Map(against.map((c) => [c.item_id, c])).values()];
    const note =
      notes
        .filter((n) => n.layer === 1 && n.code === code && (n.cause === cause || n.cause === ""))
        .sort((a, b) => (a.cause === b.cause ? (a.at < b.at ? 1 : -1) : a.cause === cause ? -1 : 1))[0] ?? null;
    out.push({ code, cause, evidence: ev, against: uniq, level: levelOf(ev.length, uniq.length), note });
  }
  const rank: Record<Level, number> = { repeat: 0, candidate: 1, fading: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || b.evidence.length - a.evidence.length || (a.evidence.at(-1)!.at < b.evidence.at(-1)!.at ? 1 : -1));
}

// 학기: 3~8월 1학기, 9~2월 2학기(1·2월은 앞 해의 2학기). 보관 보기(student_mistakes)와 같은 규칙.
export function termOf(kstDay: string): string {
  const y = Number(kstDay.slice(0, 4));
  const m = Number(kstDay.slice(5, 7));
  if (m >= 3 && m <= 8) return `${y}-1`;
  if (m >= 9) return `${y}-2`;
  return `${y - 1}-2`;
}
export const termLabel = (t: string) => `${t.slice(0, 4)}년 ${t.slice(5)}학기`;
// 학기의 처음과 끝(KST 날짜)
export function termSpan(t: string): [string, string] {
  const y = Number(t.slice(0, 4));
  return t.endsWith("-1") ? [`${y}-03-01`, `${y}-08-31`] : [`${y}-09-01`, `${y + 1}-02-${(y + 1) % 4 === 0 ? 29 : 28}`];
}

// 오답 계단: 그 원인의 함정이 있는 쌍둥이를 먼저(함정을 피해 가는 연습이 되도록)
export function preferByCause<T extends { id: string }>(cands: T[], cause: string, trapsOf: (id: string) => string[] | undefined): T[] {
  if (!cause || cause.startsWith("g:")) return cands;
  return [...cands].sort((a, b) => Number((trapsOf(b.id) ?? []).includes(cause)) - Number((trapsOf(a.id) ?? []).includes(cause)));
}

// ───────── 계단 층: 어느 단에서 멈추나 ─────────
// 단마다 묻는 이해가 다르다: 0 숫자(계산) · 1 경계(조건) · 2 뒤집기(역방향) · 3 결합
export const STEP_ASKS = ["계산", "조건", "역방향", "결합"] as const;

export type StairRow = { code: string; top: number; stop: number | null; tries: number };
// 유형마다 쌍둥이 시도에서: top = 처음부터 이어서 맞힌 가장 높은 단(-1 = 없음), stop = 두 번 놓쳐 멈춘 가장 낮은 단
export function stairRows(rows: { code: string; step: number; item_id: string; verdict: "correct" | "wrong" | "pending" }[]): StairRow[] {
  const by = new Map<string, Map<number, Map<string, string[]>>>();
  for (const r of rows) {
    const steps = by.get(r.code) ?? new Map();
    const items = steps.get(r.step) ?? new Map();
    items.set(r.item_id, [...(items.get(r.item_id) ?? []), r.verdict]);
    steps.set(r.step, items);
    by.set(r.code, steps);
  }
  const out: StairRow[] = [];
  for (const [code, steps] of by) {
    const ok = (s: number) => [...(steps.get(s)?.values() ?? [])].some((v) => v.includes("correct"));
    const stuck = (s: number) => [...(steps.get(s)?.values() ?? [])].some((v) => !v.includes("correct") && v.filter((x) => x === "wrong").length >= 2);
    let top = -1;
    while (top < 3 && ok(top + 1)) top++;
    const stops = [0, 1, 2, 3].filter((s) => stuck(s) && !ok(s));
    const tries = [...steps.values()].reduce((n, m) => n + [...m.values()].reduce((k, v) => k + v.length, 0), 0);
    out.push({ code, top, stop: stops.length ? stops[0] : null, tries });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

// 단마다 몇 유형에서 멈췄나 → 같은 단에서 두 유형 이상 멈추면 '되풀이', 하나면 '후보'
export function stairLens(rows: StairRow[]): { step: number; codes: string[]; level: Level }[] {
  return [0, 1, 2, 3]
    .map((step) => {
      const codes = rows.filter((r) => r.stop === step).map((r) => r.code);
      // 반대 근거: 그 단을 넘어선 다른 유형
      const past = rows.filter((r) => r.top >= step && r.stop !== step).length;
      return { step, codes, level: levelOf(codes.length, Math.floor(past / 2)) };
    })
    .filter((x) => x.codes.length > 0);
}

// 원인 이름을 단정하지 않는 말로(학생·학부모가 읽는 곳). 사전에서 조회된 것만 넘긴다. 없으면 빈 문자열.
export const asPossibility = (name: string) => (name ? `'${name}'일 때 나오는 값과 같습니다. 그럴 수도 있는 한 가지 길입니다.` : "");

// ───────── 반의 약점: 기간 안 첫 답이 틀린 문항을 유형별로 ─────────
export type WeakRow = { student_id: string; item_id: string; verdict: string; created_at: string; cause?: string | null; items: { parah_code: string } | null };

export function weakFrom(rows: WeakRow[]): { code: string; wrongs: number; students: number; cause: string; causeN: number }[] {
  // 학생 × 문항마다 기간 안의 첫 답만
  const first = new Map<string, WeakRow>();
  for (const r of [...rows].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    const k = `${r.student_id} ${r.item_id}`;
    if (!first.has(k)) first.set(k, r);
  }
  const by = new Map<string, { wrongs: number; who: Set<string>; causes: Map<string, number> }>();
  for (const r of first.values()) {
    const code = r.items?.parah_code;
    if (!code || r.verdict !== "wrong") continue;
    const e = by.get(code) ?? { wrongs: 0, who: new Set<string>(), causes: new Map<string, number>() };
    e.wrongs++;
    e.who.add(r.student_id);
    const c = firstCause(r.cause);
    if (c) e.causes.set(c, (e.causes.get(c) ?? 0) + 1);
    by.set(code, e);
  }
  return [...by]
    .map(([code, e]) => {
      const top = [...e.causes].sort((a, b) => b[1] - a[1])[0];
      return { code, wrongs: e.wrongs, students: e.who.size, cause: top?.[0] ?? "", causeN: top?.[1] ?? 0 };
    })
    .sort((a, b) => b.students - a.students || b.wrongs - a.wrongs || a.code.localeCompare(b.code));
}

