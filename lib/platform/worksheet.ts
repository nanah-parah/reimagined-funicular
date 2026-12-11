// 학습지 — 파라 학습지 패밀리(기본형·서술형·연산형·리빌드)의 규칙. 순수 함수만 둔다.
// 번호는 왼쪽 단 위→아래, 그다음 오른쪽 단. 행 단위로 매기지 않는다.

export type Form = "basic" | "essay" | "drill" | "rebuild";

export const FORMS: Record<Form, { label: string; sub: string; perPage: number; cols: number }> = {
  basic: { label: "기본형", sub: "2단 6·4분할", perPage: 6, cols: 2 },
  essay: { label: "서술형", sub: "왼쪽 기둥", perPage: 3, cols: 1 },
  drill: { label: "연산형", sub: "3단 9문항", perPage: 9, cols: 3 },
  rebuild: { label: "리빌드", sub: "오답 · 계단", perPage: 4, cols: 2 },
};

export const isForm = (v: string): v is Form => v in FORMS;

// 기본형만 나눔을 고른다: 6분할(2단×3행) 또는 4분할(2단×2행, 풀이 칸이 넓다).
export type Split = 4 | 6;
export const splitOf = (form: Form, v: unknown): Split | null => (form === "basic" ? (Number(v) === 4 ? 4 : 6) : null);
// 기본형의 머리: 학습지 패밀리 띠형(family) 또는 원래 파라수학 기출 시험지 머리 v5(exam).
export type Head = "family" | "exam";
export const headOf = (form: Form, v: unknown): Head | null => (form === "basic" ? (v === "exam" ? "exam" : "family") : null);
const perPageOf = (form: Form, split?: Split | null) => (form === "basic" && split ? split : FORMS[form].perPage);

const EN = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const en = (n: number) => EN[n] ?? String(n);
const qs = (n: number) => `${en(n)} question${n === 1 ? "" : "s"}`;

// 마스트헤드 문안의 기본값 — 학습지 패밀리 시안 그대로. 원장이 학습지마다 고친다.
// 줄바꿈은 "|", 리빌드의 두 번째 낱말 밑 문장은 "||" 뒤에.
export function mastDefaults(form: Form, count: number, head?: Head | null): { word_a: string; word_b: string; lead: string; stanza: string; spine: string } {
  if (form === "basic" && head === "exam")
    // 기출 머리 v5 — 낱말 둘은 수학적 동작, 가운데 두 줄은 받는 사람의 상황, 세로 한 줄은 둘을 잇는 문장.
    // 스탠자는 낱말마다 3~4행: "|" 로 행, "||" 로 첫 낱말과 둘째 낱말을 나눈다.
    return {
      word_a: "Divide",
      word_b: "Remain",
      lead: `${qs(count)},|one evening.`,
      stanza: "A DIVISION LEAVES|ONE NUMBER BEHIND,|AND THAT NUMBER|STILL REMEMBERS.||WHAT REMAINS|IS THE WHOLE,|SEEN SMALL.",
      spine: "one number left, and it still knows the whole",
    };
  return { ...familyDefaults(form, count), spine: "" };
}

function familyDefaults(form: Form, count: number) {
  switch (form) {
    case "basic":
      return { word_a: "Divide", word_b: "Remain", lead: `${qs(count)}, one evening.`, stanza: "A DIVISION LEAVES ONE NUMBER BEHIND, AND THAT NUMBER STILL REMEMBERS THE WHOLE." };
    case "essay":
      return { word_a: "Substitute", word_b: "Remainder", lead: "reasons first,|the answer last.", stanza: "ONE NUMBER IN PLACE OF X,|AND THE WHOLE DIVISION|ANSWERS AT ONCE." };
    case "drill":
      return { word_a: "Evaluate", word_b: "Remainder", lead: `${en(count)}, before the bell.`, stanza: "PUT THE ROOT IN,|READ WHAT IS LEFT,|NEVER DIVIDE TWICE." };
    case "rebuild":
      return { word_a: "Remainder", word_b: "Rebuild", lead: "one that slipped,|now asked three ways.", stanza: "A DIVISION LEAVES ONE NUMBER BEHIND,|AND THAT NUMBER STILL REMEMBERS.||TWO REMAINDERS, ONE SHAPE.|WHAT IS LEFT IS THE SHAPE ITSELF." };
  }
}

export function formNote(form: Form, count: number, points?: number) {
  if (form === "essay") return `${count}문항${points ? ` · ${points}점` : ""}`;
  if (form === "drill") return `3단 · ${count}문항`;
  if (form === "rebuild") return `원 문항 + 쌍둥이 ${Math.max(0, count - 1)}`;
  return `${FORMS[form].label} · ${count}문항`;
}

// 마스트헤드 칸의 값이 문항 수로 자동으로 만든 문안인가. 그렇다면 문항이 바뀔 때 다시 만든다.
// 원장이 직접 고친 문안은 그대로 둔다.
export function isAutoMast(form: Form, field: "word_a" | "word_b" | "lead" | "stanza" | "spine" | "note", value: string) {
  if (field === "note") return /^(?:(?:기본형|서술형|연산형|리빌드|3단) · )?\d+문항(?: · \d+점)?$|^원 문항 \+ 쌍둥이 \d+$/.test(value);
  for (const head of ["family", "exam"] as const)
    for (let n = 0; n <= 60; n++) if (mastDefaults(form, n, head)[field] === value) return true;
  return false;
}

// 쪽 나누기. 한 쪽의 문항을 단으로 — 왼쪽 단을 위에서 아래로 다 채운 뒤 오른쪽 단.
export function paginate<T>(items: T[], form: Form, split?: Split | null): { columns: T[][]; first: number }[] {
  const { cols } = FORMS[form];
  const perPage = perPageOf(form, split);
  const rows = perPage / cols;
  const pages: { columns: T[][]; first: number }[] = [];
  for (let i = 0; i < items.length; i += perPage) {
    const chunk = items.slice(i, i + perPage);
    const columns = Array.from({ length: cols }, (_, c) => chunk.slice(c * rows, c * rows + rows));
    pages.push({ columns, first: i + 1 });
  }
  return pages;
}

export const STEP_TAG = ["숫자", "경계", "뒤집기", "결합"] as const;

export type PoolItem = { id: string; code: string; step: number | null; seq: string };
export type Pick = { itemId: string; code: string; step: number | null; label: string };

// 시드가 있는 섞기 — 같은 학습지를 다시 열어도 같은 순서.
export function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 쌍둥이 고르기: 유형마다 고른 단계를 한 문항씩. 받는 학생이 아직 안 푼 것을 먼저.
// 씨앗(쌍둥이)이 없는 유형·단계는 missing 으로 돌려준다 — 그 유형은 책 번호 과제로 낸다.
export function pickTwins(
  codes: string[],
  steps: number[],
  pool: PoolItem[],
  seen: Set<string>,
  order: "type" | "mix",
  seed = 1
): { picks: Pick[]; missing: { code: string; step: number }[] } {
  const picks: Pick[] = [];
  const missing: { code: string; step: number }[] = [];
  const used = new Set<string>();
  for (const code of codes) {
    for (const step of steps) {
      const cands = pool
        .filter((p) => p.code === code && p.step === step && !used.has(p.id))
        .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || a.seq.localeCompare(b.seq));
      const c = cands[0];
      if (!c) {
        missing.push({ code, step });
        continue;
      }
      used.add(c.id);
      picks.push({ itemId: c.id, code, step, label: `STEP ${step} ${STEP_TAG[step] ?? ""}`.trim() });
    }
  }
  return { picks: order === "mix" ? shuffle(picks, seed) : picks, missing };
}

// 자체교재(ELICIT) 문항 고르기: 유형마다 n문항, 안 푼 것 먼저, 교재 순서대로.
export function pickOwn(
  codes: string[],
  perType: number,
  pool: PoolItem[],
  seen: Set<string>,
  order: "type" | "mix",
  seed = 1
): { picks: Pick[]; missing: { code: string; step: number }[] } {
  const picks: Pick[] = [];
  const missing: { code: string; step: number }[] = [];
  for (const code of codes) {
    const cands = pool
      .filter((p) => p.code === code && p.step === null)
      .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || a.seq.localeCompare(b.seq))
      .slice(0, perType)
      .sort((a, b) => a.seq.localeCompare(b.seq));
    if (cands.length === 0) missing.push({ code, step: -1 });
    for (const c of cands) picks.push({ itemId: c.id, code, step: null, label: "" });
  }
  return { picks: order === "mix" ? shuffle(picks, seed) : picks, missing };
}

// 씨앗이 없는 유형을 학생이 가진 책의 번호 범위로: 같은 코드가 이어지는 첫 묶음.
export function bookRun(items: { seq: string; code: string }[], code: string): { from: string; to: string; count: number } | null {
  const sorted = [...items].sort((a, b) => a.seq.localeCompare(b.seq));
  let start = -1;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].code === code) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      return { from: sorted[start].seq, to: sorted[i - 1].seq, count: i - start };
    }
  }
  return start >= 0 ? { from: sorted[start].seq, to: sorted[sorted.length - 1].seq, count: sorted.length - start } : null;
}

export const wsNo = (no: number) => String(no).padStart(2, "0");
