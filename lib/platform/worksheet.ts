import { LEADS, fillLead, isCopyValue, leadTemplate, unitCopy, type Character } from "./mastCopy";

// 학습지 — 파라 학습지 패밀리(기본형·서술형·연산형·리빌드)의 규칙. 순수 함수만 둔다.
// 번호는 왼쪽 단 위→아래, 그다음 오른쪽 단. 행 단위로 매기지 않는다.

export type Form = "basic" | "essay" | "drill" | "rebuild";

export const FORMS: Record<Form, { label: string; sub: string; perPage: number; cols: number }> = {
  basic: { label: "기본형", sub: "2단 6·4분할", perPage: 6, cols: 2 },
  essay: { label: "서술형", sub: "왼쪽 기둥", perPage: 3, cols: 1 },
  drill: { label: "연산형", sub: "3단 9문항", perPage: 9, cols: 3 },
  rebuild: { label: "리빌드", sub: "오답 · 계단", perPage: 4, cols: 2 },
};

// 세로 한 줄을 쓰는 머리: 기출 머리 v5 와 리빌드 계단.
export const hasSpine = (form: Form, head?: Head | null) => form === "rebuild" || (form === "basic" && (head === "exam" || head === "color"));

export const isForm = (v: string): v is Form => v in FORMS;

// 나눔(원장 12-15): 템플릿마다 고를 수 있는 것만. 기본형 4·6, 서술형 2·3, 연산형 4·6·9, 리빌드 2·4·6.
export type Split = 2 | 3 | 4 | 6 | 9;
export const SPLIT_OPTIONS: Record<Form, Split[]> = { basic: [4, 6], essay: [2, 3], drill: [4, 6, 9], rebuild: [2, 4, 6] };
// 새로 만드는 학습지의 기본
export const SPLIT_NEW: Record<Form, Split> = { basic: 4, essay: 2, drill: 4, rebuild: 4 };
// 나눔을 저장하지 않던 때 만든 학습지(split 없음)는 그때 모양대로
const SPLIT_SAVED: Record<Form, Split> = { basic: 6, essay: 3, drill: 9, rebuild: 4 };
export const splitOf = (form: Form, v: unknown, fresh = false): Split => {
  const n = Number(v) as Split;
  return SPLIT_OPTIONS[form].includes(n) ? n : fresh ? SPLIT_NEW[form] : SPLIT_SAVED[form];
};
// 한 쪽의 단 × 칸
export function gridOf(form: Form, split?: Split | null): { cols: number; rows: number } {
  const n = split && SPLIT_OPTIONS[form].includes(split) ? split : SPLIT_SAVED[form];
  if (form === "essay") return { cols: 1, rows: n };
  if (n === 9) return { cols: 3, rows: 3 };
  return { cols: 2, rows: n / 2 };
}
// 기본형의 머리: 학습지 패밀리 띠형(family) 또는 원래 파라수학 기출 시험지 머리 v5(exam).
// 12-15 원장: 기본형은 먹·레드 v5(exam)가 기본, 팔레트를 쓰는 둘째 판은 컬러(color). 띠형(family)은 예전 학습지용.
export type Head = "family" | "exam" | "color";
export const headOf = (form: Form, v: unknown): Head | null => (form === "basic" ? (v === "exam" ? "exam" : v === "color" ? "color" : "family") : null);

const EN = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const en = (n: number) => EN[n] ?? String(n);
const qs = (n: number) => `${en(n)} question${n === 1 ? "" : "s"}`;

// 마스트헤드 문안의 기본값 — 학습지 패밀리 시안 그대로. 원장이 학습지마다 고친다.
// 줄바꿈은 "|", 리빌드의 두 번째 낱말 밑 문장은 "||" 뒤에.
export function mastDefaults(
  form: Form,
  count: number,
  head?: Head | null,
  ctx?: { codes: string[]; character: Character },
): { word_a: string; word_b: string; lead: string; stanza: string; spine: string } {
  if (form === "basic" && (head === "exam" || head === "color")) {
    // 기출 머리 v5·한 칸 — 낱말 둘·스탠자·세로 한 줄은 단원에서, 가운데 두 줄은 성격에서(lib/platform/mastCopy.ts).
    const u = unitCopy(ctx?.codes ?? []);
    return { ...u, lead: fillLead(LEADS[ctx?.character ?? "order"], count) };
  }
  // 리빌드도 계단과 정보 표 사이에 세로 한 줄(twin-ladder 템플릿 12-14). 띠형·서술형·연산형에는 자리가 없다.
  return { ...familyDefaults(form, count), spine: form === "rebuild" ? "one remainder, and the whole shape returns" : "" };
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

// note 칸 꼬리: 섞은 문제지와 시간 칸
export function orderNote(order: Order, time = 0) {
  return (order === "mix" ? " · 섞기" : order === "mixall" ? " · 넘나들며 섞기" : "") + (order === "mixall" && time > 0 ? ` · ${time}분` : "");
}

export function formNote(form: Form, count: number, points?: number) {
  if (form === "essay") return `${count}문항${points ? ` · ${points}점` : ""}`;
  if (form === "drill") return `연산형 · ${count}문항`;
  if (form === "rebuild") return `원 문항 + 쌍둥이 ${Math.max(0, count - 1)}`;
  return `${FORMS[form].label} · ${count}문항`;
}

// 마스트헤드 칸의 값이 문항 수로 자동으로 만든 문안인가. 그렇다면 문항이 바뀔 때 다시 만든다.
// 원장이 직접 고친 문안은 그대로 둔다.
export function isAutoMast(form: Form, field: "word_a" | "word_b" | "lead" | "stanza" | "spine" | "note", value: string) {
  if (field === "note") return /^(?:(?:기본형|서술형|연산형|리빌드|3단) · )?\d+문항(?: · \d+점)?(?: · (?:섞기|넘나들며 섞기))?(?: · \d+분)?$|^원 문항 \+ 쌍둥이 \d+$/.test(value);
  // 기본형 v5·한 칸: 단원·성격에서 지은 문안(어느 단원·성격이든)
  if (form === "basic" && field !== "lead" && isCopyValue(field, value)) return true;
  if (form === "basic" && field === "lead" && leadTemplate(value)) return true;
  for (const head of ["family", "exam"] as const)
    for (let n = 0; n <= 60; n++) if (mastDefaults(form, n, head)[field] === value) return true;
  return false;
}

// 쪽 나누기. 한 쪽의 문항을 단으로 — 왼쪽 단을 위에서 아래로 다 채운 뒤 오른쪽 단.
export function paginate<T>(items: T[], form: Form, split?: Split | null): { columns: T[][]; first: number }[] {
  const { cols, rows } = gridOf(form, split);
  const perPage = cols * rows;
  const pages: { columns: T[][]; first: number }[] = [];
  for (let i = 0; i < items.length; i += perPage) {
    const chunk = items.slice(i, i + perPage);
    const columns = Array.from({ length: cols }, (_, c) => chunk.slice(c * rows, c * rows + rows));
    pages.push({ columns, first: i + 1 });
  }
  return pages;
}

export const STEP_TAG = ["숫자", "경계", "뒤집기", "결합"] as const;

export type PoolItem = { id: string; code: string; step: number | null; seq: string; twinOf?: string | null }; // twinOf: 이 쌍둥이가 본뜬 문항(items.twin_of)
export type Pick = { itemId: string; code: string; step: number | null; label: string; of?: string }; // of: 같은 문제 묶음(번호로 고른 책 문항)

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

// 문제지 순서와 배치(parah-twin-ladder 12-14판).
// 순서: 유형순(절차 익히기) · 단원 안에서 섞기(도구 고르기) · 단원 넘나들며 섞기(실전, 시간 칸).
// 배치: 붙여 두기(같은 문제의 쌍둥이를 나란히) · 흩어 두기(떼어 놓아 간격을 둠). 유형순이면 흩어도 유형 안에서만.
// 섞을 때는 같은 유형이 연달아 놓이지 않게 하고, 시드로 정해 다시 열어도 같은 순서.
export type Order = "type" | "mix" | "mixall";
export type Lay = "near" | "far";
export const isOrder = (v: string): v is Order => v === "type" || v === "mix" || v === "mixall";

// 차례대로 놓되 바로 앞과 key 가 같은 것은 될 수 있으면 뒤로 미룬다
function spread<T>(units: T[][], key: (u: T[]) => string): T[][] {
  const left = [...units];
  const out: T[][] = [];
  while (left.length) {
    const last = out.length ? key(out[out.length - 1]) : null;
    const i = Math.max(0, left.findIndex((u) => key(u) !== last));
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

// 유형 순서로 고른 목록을 순서·배치대로 다시 놓는다. group 은 '같은 문제'의 묶음(없으면 유형).
export function arrange<T extends { code: string; step?: number | null }>(list: T[], o: { order: Order; lay: Lay; seed: number }, group: (t: T) => string = (t) => t.code): T[] {
  const runs = (xs: T[], k: (t: T) => string) => {
    const m = new Map<string, T[]>();
    for (const x of xs) m.set(k(x), [...(m.get(k(x)) ?? []), x]);
    return [...m.values()];
  };
  if (o.order === "type") {
    if (o.lay === "near") return list;
    // 유형 안에서만 흩는다: 같은 문제(묶음이 유형뿐이면 같은 STEP)끼리 번갈아
    return runs(list, (t) => t.code).flatMap((typeRun) => {
      const sub = runs(typeRun, (t) => (group(t) !== t.code ? group(t) : `s${t.step ?? ""}`));
      const out: T[] = [];
      for (let i = 0; out.length < typeRun.length; i++) for (const g of sub) if (g[i]) out.push(g[i]);
      return out;
    });
  }
  const mixed = (xs: T[], seed: number) => {
    const units = o.lay === "near" ? runs(xs, group) : xs.map((x) => [x]);
    return spread(shuffle(units, seed), (u) => u[0].code).flat();
  };
  if (o.order === "mixall") return mixed(list, o.seed);
  // 단원 안에서: 소단원(유형 코드 앞 다섯 글자) 차례는 그대로, 그 안에서 섞는다
  return runs(list, (t) => t.code.slice(0, 5)).flatMap((u, i) => mixed(u, o.seed + i));
}

// 쌍둥이 고르기: 유형마다 고른 단계를 한 문항씩. 받는 학생이 아직 안 푼 것을 먼저.
// 씨앗(쌍둥이)이 없는 유형·단계는 missing 으로 돌려준다 — 그 유형은 책 번호 과제로 낸다.
export function pickTwins(
  codes: string[],
  steps: number[],
  pool: PoolItem[],
  seen: Set<string>,
  order: "type" | "mix",
  seed = 1,
  counts: number | number[] = 1, // STEP마다 몇 문항(배열이면 STEP 번호로). 은행에 그만큼 없으면 있는 만큼.
  prefer?: (p: PoolItem) => boolean // 먼저 고를 것(반 약점의 원인 함정이 든 쌍둥이)
): { picks: Pick[]; missing: { code: string; step: number }[] } {
  const picks: Pick[] = [];
  const missing: { code: string; step: number }[] = [];
  const used = new Set<string>();
  for (const code of codes) {
    for (const step of steps) {
      const cands = pool
        .filter((p) => p.code === code && p.step === step && !used.has(p.id))
        .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || (prefer ? Number(prefer(b)) - Number(prefer(a)) : 0) || a.seq.localeCompare(b.seq));
      if (cands.length === 0) {
        missing.push({ code, step });
        continue;
      }
      for (const c of cands.slice(0, Math.max(1, typeof counts === "number" ? counts : counts[step] ?? 1))) {
        used.add(c.id);
        picks.push({ itemId: c.id, code, step, label: `STEP ${step} ${STEP_TAG[step] ?? ""}`.trim() });
      }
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

// 유형을 고르기 전 미리보기 — 학습지 형태만 보여 주는 견본 문항(공통수학1). 실제 출제에는 쓰지 않는다.
const SAMPLE_BODIES = [
  "다항식 $x^3-2x^2+ax+6$ 이 $x-1$ 로 나누어떨어질 때, 상수 $a$ 의 값을 구하시오.",
  "이차방정식 $x^2-4x+k=0$ 이 서로 다른 두 실근을 갖도록 하는 정수 $k$ 의 최댓값을 구하시오.",
  "복소수 $(2+i)(3-2i)$ 를 $a+bi$ 꼴로 나타낼 때, 실수 $a,\\ b$ 에 대하여 $a+b$ 의 값을 구하시오.",
  "부등식 $|x-2|<3$ 을 만족시키는 정수 $x$ 의 개수를 구하시오.",
  "$x+y=4,\\ xy=1$ 일 때, $x^3+y^3$ 의 값을 구하시오.",
  "이차함수 $y=x^2-2ax+a^2+2a$ 의 최솟값이 $6$ 일 때, 상수 $a$ 의 값을 구하시오.",
];

export function sampleItems(form: Form): { body: string; points: number; group?: string; step?: number | null; origin?: string }[] {
  if (form === "rebuild")
    return [null, 0, 1, 2].map((step, i) => ({ body: SAMPLE_BODIES[i], points: 4, group: "견본", step, ...(step === null ? { origin: "학습지 03 · 02번" } : {}) }));
  return SAMPLE_BODIES.map((body, i) => ({ body, points: form === "essay" ? [6, 6, 8, 6, 7, 7][i] : 4 }));
}

// 번호로 고르기: 책 문항을 단원 → 묶음 → 번호로 묶는다. book_no 가 "STEP1 01" 꼴이면 앞 낱말이 묶음,
// "0257" 처럼 번호만 있으면 50개씩 끊어 "0201–0250" 묶음으로.
export type BookNo = { seq: string; no: string; code: string; body?: string };
export type BookUnit = { unit: string; paged?: boolean; groups: { label: string; sub?: string; items: BookNo[] }[] };
type BookRow = { seq: string; book_no: string; part: string; parah_code: string; body?: string; page?: number | null };
// 책 번호 "STEP1 01" → ["STEP1", "01"], "0257" → ["", "0257"]
const splitNo = (b: string): [string, string] => {
  const m = b.trim().match(/^(.*\S)\s+(\S+)$/);
  return m ? [m[1], m[2]] : ["", b.trim()];
};
// 교재 번호를 단원 → 쪽(쪽 정보가 있으면) 또는 단원 → STEP 묶음으로 나눈다(매쓰플랫 흐름).
export function bookGroups(rows: BookRow[]): BookUnit[] {
  const sorted = [...rows].sort((a, b) => a.seq.localeCompare(b.seq, "ko", { numeric: true }));
  const units: BookUnit[] = [];
  const unitOf = (name: string) => {
    let u = units.find((x) => x.unit === name);
    if (!u) units.push((u = { unit: name, groups: [] }));
    return u;
  };
  const paged = sorted.length > 0 && sorted.every((r) => r.page != null);
  if (paged) {
    for (const r of sorted) {
      const u = unitOf(r.part || "단원 없음");
      u.paged = true;
      const label = `${r.page}쪽`;
      let g = u.groups.find((x) => x.label === label);
      if (!g) u.groups.push((g = { label, items: [] }));
      g.items.push({ seq: r.seq, no: r.book_no.trim() || r.seq, code: r.parah_code, body: r.body || undefined });
    }
    // 한 쪽이 한 묶음(STEP1 등)이면 묶음 이름은 옆에 작게, 카드는 번호만
    for (const u of units)
      for (const g of u.groups) {
        const heads = [...new Set(g.items.map((i) => splitNo(i.no)[0]))];
        if (heads.length === 1) {
          if (heads[0]) g.sub = heads[0];
          g.items = g.items.map((i) => ({ ...i, no: splitNo(i.no)[1] }));
        } else g.sub = heads.filter(Boolean).join(" · ");
      }
    return units;
  }
  const bare: Map<string, BookNo[]> = new Map();
  for (const r of sorted) {
    const unit = r.part || "단원 없음";
    const u = unitOf(unit);
    const [head, no] = splitNo(r.book_no);
    if (head) {
      let g = u.groups.find((x) => x.label === head);
      if (!g) u.groups.push((g = { label: head, items: [] }));
      g.items.push({ seq: r.seq, no, code: r.parah_code, body: r.body || undefined });
    } else {
      bare.set(unit, [...(bare.get(unit) ?? []), { seq: r.seq, no: no || r.seq, code: r.parah_code, body: r.body || undefined }]);
    }
  }
  for (const [unit, list] of bare) {
    const u = units.find((x) => x.unit === unit)!;
    for (let i = 0; i < list.length; i += 50) {
      const part = list.slice(i, i + 50);
      u.groups.push({ label: `${part[0].no}~${part[part.length - 1].no}`, items: part });
    }
  }
  return units;
}

// 번호로 고른 책 문항으로 학습지 문항을 정한다(매쓰플랫 흐름).
// 원문항을 넣을지, 문항마다 같은 유형 쌍둥이 몇 개를 붙일지, 객관식·주관식만, 이미 푼 문항 빼기, 유형별 최대.
export type BookPickOpts = { keep: boolean; twins: number; qtype: "all" | "mc" | "sa"; fresh: boolean; cap: number; order: "type" | "mix"; seed: number };
export type KindItem = { id: string; code: string; seq: string; kind: string; step?: number | null };
export function bookPicks(chosen: KindItem[], pool: KindItem[], seen: Set<string>, o: BookPickOpts): Pick[] {
  const okKind = (k: string) => o.qtype === "all" || (o.qtype === "mc" ? k === "객관식" : k !== "객관식");
  const ok = (x: KindItem) => okKind(x.kind) && !(o.fresh && seen.has(x.id));
  const used = new Set<string>();
  let out: Pick[] = [];
  for (const c of [...chosen].sort((a, b) => a.seq.localeCompare(b.seq, "ko", { numeric: true }))) {
    if (o.keep && ok(c) && !used.has(c.id)) {
      used.add(c.id);
      out.push({ itemId: c.id, code: c.code, step: null, label: "", of: c.id });
    }
    if (o.twins > 0 && c.code) {
      const cands = pool
        .filter((p) => p.code === c.code && !used.has(p.id) && ok(p))
        .sort((a, b) => (a.step ?? 0) - (b.step ?? 0) || Number(seen.has(a.id)) - Number(seen.has(b.id)) || a.seq.localeCompare(b.seq));
      for (const t of cands.slice(0, o.twins)) {
        used.add(t.id);
        out.push({ itemId: t.id, code: c.code, step: t.step ?? null, label: t.step != null ? `STEP ${t.step} ${STEP_TAG[t.step] ?? ""}`.trim() : "", of: c.id });
      }
    }
  }
  if (o.cap > 0) {
    const n = new Map<string, number>();
    out = out.filter((p) => {
      const k = (n.get(p.code) ?? 0) + 1;
      n.set(p.code, k);
      return k <= o.cap;
    });
  }
  return o.order === "mix" ? shuffle(out, o.seed) : out;
}
