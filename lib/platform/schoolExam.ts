// 학교 기출 · OMR 모의고사 · 누적 성적표(원장 12-12) — 값으로 계산하는 부분만. 서버·테스트 어디서나 쓴다.
//
// 성적표 규칙은 원장이 쓰는 양식(2025 기출성적표 세 장) 그대로다.
//  · 맞힌 문항 / 전체 문항. 오답에는 무응답을 넣는다(오답률 = (오답 + 무응답) / 출제).
//  · 회차 점수는 그 학교 배점으로. 학교마다 배점이 달라 단원 비교는 점수가 아니라 문항 수로 한다.
//  · 단원 A·B·C… 는 학원 단원 묶음(exam_units)의 순서로 붙인다. 유형은 소단원 이름이 같은 문항을 묶은 것.
//  · 집중 단원: 출제 3문항 이상인 단원 가운데 오답 비율 상위 3개.
//  · 자주 틀린 유형: 같은 유형을 2회 이상 틀린 것만. 많이 틀린 순, 같으면 비율 높은 순.
//  · 오답 원인은 사전(school_exam_traps)에 등록된 값과 같을 때만 후보로 남긴다. 지어내지 않는다.
import { grade } from "./grading";
import { josa } from "./accounts";

export const ITEM_KINDS = ["객관식", "단답형", "서술형"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const EXAM_KINDS = ["중간", "기말"] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];
export const GRADES = ["중1", "중2", "중3", "고1", "고2", "고3"] as const;

// OMR 구성 한 덩어리: 객관식 18문항(선택지 5) · 서술형 5문항('서' 1…)
export type Section = { kind: ItemKind; count: number; choices: number; prefix: string; points: number; start: number };
export const DEFAULT_PREFIX: Record<ItemKind, string> = { 객관식: "", 단답형: "단", 서술형: "서" };
export const DEFAULT_SECTIONS: Section[] = [
  { kind: "객관식", count: 18, choices: 5, prefix: "", points: 4, start: 1 },
  { kind: "서술형", count: 5, choices: 5, prefix: "서", points: 5.6, start: 1 },
];

const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

// 저장된 구성을 믿지 않고 다시 다듬는다(잘못된 값은 기본으로).
export function cleanLayout(raw: unknown): Section[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const kind = (ITEM_KINDS as readonly string[]).includes(String(o.kind)) ? (String(o.kind) as ItemKind) : "객관식";
      return {
        kind,
        count: clamp(Math.round(num(o.count, 0)), 0, 60),
        choices: clamp(Math.round(num(o.choices, 5)), 2, 10),
        prefix: String(o.prefix ?? DEFAULT_PREFIX[kind]).slice(0, 4),
        points: clamp(num(o.points, 0), 0, 100),
        start: clamp(Math.round(num(o.start, 1)), 1, 99),
      };
    })
    .filter((s) => s.count > 0);
}

export type DraftItem = {
  no: number;
  kind: ItemKind;
  label: string;
  choices: number;
  points: number;
  answer_kind: string;
  answer: string;
  unit: string;
  topic: string;
  parah_code: string;
};

// 구성대로 빈 문항표를 만든다. 번호는 접두어마다 이어 센다: 객관식 1…18, 서술형 서1…서5.
// 서답형 접두어를 비우면 객관식 번호에 이어서(19, 20 …) 붙는다. start 는 그 접두어의 첫 번호를 바꿀 때만.
export function itemsFromLayout(layout: Section[], keep: DraftItem[] = []): DraftItem[] {
  const out: DraftItem[] = [];
  const counter = new Map<string, number>();
  const byLabel = new Map(keep.map((k) => [k.label, k]));
  for (const s of layout) {
    const first = !counter.has(s.prefix);
    let n = first ? s.start - 1 : counter.get(s.prefix)!;
    for (let i = 0; i < s.count; i++) {
      n += 1;
      counter.set(s.prefix, n);
      const label = `${s.prefix}${n}`;
      const old = byLabel.get(label);
      out.push({
        no: out.length + 1,
        kind: s.kind,
        label,
        choices: s.choices,
        points: old?.kind === s.kind ? old.points : s.points,
        answer_kind: s.kind === "객관식" ? "객관식" : old && old.kind === s.kind ? old.answer_kind : "수",
        answer: old?.kind === s.kind ? old.answer : "",
        unit: old?.unit ?? "",
        topic: old?.topic ?? "",
        parah_code: old?.parah_code ?? "",
      });
    }
  }
  return out;
}

export const pointSum = (items: { points: number }[]) => Math.round(items.reduce((a, b) => a + (Number(b.points) || 0), 0) * 100) / 100;

// 객관식 한 줄 입력: "4 3 5 2" 또는 "4352". 0 · . · - 는 무응답. ①~⑤ 도 읽는다.
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩";
export function readChoiceLine(line: string): string[] {
  const t = line.trim();
  if (!t) return [];
  const toks = /[\s,/]/.test(t) ? t.split(/[\s,/]+/).filter(Boolean) : [...t];
  return toks.map((x) => {
    const c = CIRCLED.indexOf(x);
    if (c >= 0) return String(c + 1);
    if (/^(0|\.|-|x|X)$/.test(x)) return "";
    return /^\d+$/.test(x) ? x : "";
  });
}

// 점수 한 줄: "4 4 4.3 3.8"
export function readPointLine(line: string): number[] {
  return line.trim().split(/[\s,/]+/).filter(Boolean).map((x) => num(x, 0));
}

// ───────── 이름 ─────────
// 문일여고 → 문일, 인천고등학교 → 인천, 만수중 → 만수
export function shortSchool(school: string): string {
  const s = school.trim().replace(/\s+/g, "");
  const cut = s.replace(/(여자고등학교|고등학교|여자중학교|중학교|여고|여중|고|중)$/, "");
  return cut || s;
}

export function gradeLong(grade: string): string {
  const m = grade.trim().match(/^(중|고)\s*(\d)/);
  if (!m) return grade;
  return `${m[1] === "고" ? "고등학교" : "중학교"} ${m[2]}학년`;
}
export const gradeNo = (grade: string) => Number(grade.match(/\d/)?.[0] ?? 0);

export type ExamMeta = { school: string; short?: string; grade: string; year: number; semester: number; kind: string; course?: string };
export const termText = (semester: number, kind: string) => `${semester}학기 ${kind}`;
// 문일여고 2025 2학년 2학기 기말
export const examTitle = (e: ExamMeta) => `${e.school} ${e.year} ${gradeNo(e.grade)}학년 ${termText(e.semester, e.kind)}`;
// 고2 2학기 기말 대비
export const prepTitle = (grade: string, semester: number, kind: string) => `${grade} ${termText(semester, kind)} 대비`;

// ───────── 채점 ─────────
export type Verdict = "correct" | "wrong" | "blank" | "pending";
export type Trap = { value: string; cause: string };

export function markOf(item: { kind: string; answer_kind: string }, answer: string, submitted: string): Verdict {
  const sub = submitted.trim();
  if (!sub) return "blank";
  if (!answer.trim()) return "pending";
  const v = grade(item.kind === "객관식" ? "객관식" : item.answer_kind || "수", answer, sub);
  return v === "correct" ? "correct" : v === "pending" ? "pending" : "wrong";
}

// 오답 원인 후보: 사전 값과 같을 때만(오답 원인 스레드 cause.ts diagnose 의 사전 대조와 같은 규칙). 없으면 ''(미상).
export function trapCause(item: { kind: string; answer_kind: string }, answer: string, submitted: string, traps: Trap[]): string {
  const sub = submitted.trim();
  if (!sub || !answer.trim()) return "";
  const kind = item.kind === "객관식" ? "객관식" : item.answer_kind || "수";
  const hit = [...new Set(traps.filter((t) => t.value.trim() && grade(kind, t.value, sub) === "correct" && grade(kind, answer, t.value) !== "correct").map((t) => t.cause))];
  return hit.slice(0, 3).join("|");
}

export function fmtScore(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(Math.round(r * 10)) && Math.abs(r * 10 - Math.round(r * 10)) < 1e-9 ? r.toFixed(1) : r.toFixed(2);
}

// ───────── 누적 성적표 ─────────
export type ReportItem = { id: string; no: number; kind: string; label: string; points: number; unit: string; topic: string };
export type ReportRound = {
  exam: ExamMeta & { id: string; items: ReportItem[] };
  ord: number;
  takenOn: string;
  marks: Record<string, { verdict: Verdict; cause?: string | null }>;
};

export type Report = {
  rounds: { id: string; title: string; score: number; max: number; n: number; wrong: number; blank: number; pending: number; lost: string[] }[];
  total: number;
  correct: number;
  missed: number;
  blank: number;
  pending: number;
  kinds: string; // 선택형·서답형
  units: { letter: string; name: string; asked: number; missed: number; rate: number; focus: boolean }[];
  topics: { name: string; unit: string; missed: number; asked: number; refs: string[] }[];
  summary: { t: string; b?: boolean }[];
};

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const pct = (r: number) => `${Math.round(r * 100)}%`;
const lost = (v: Verdict) => v === "wrong" || v === "blank";

export function buildReport(roundsIn: ReportRound[], unitOrder: string[]): Report {
  const rounds = [...roundsIn].sort((a, b) => (a.takenOn === b.takenOn ? a.ord - b.ord : a.takenOn < b.takenOn ? -1 : 1));

  // 단원 글자: 학원 단원 순서 → 그 밖 단원은 처음 나온 순서 → 비어 있으면 '단원 미정'
  const seen: string[] = [];
  for (const r of rounds) for (const it of r.exam.items) {
    const u = it.unit.trim() || "단원 미정";
    if (!seen.includes(u)) seen.push(u);
  }
  const rank = (u: string) => (u === "단원 미정" ? 1e6 : unitOrder.indexOf(u) >= 0 ? unitOrder.indexOf(u) : 1e3 + seen.indexOf(u));
  const unitNames = [...seen].sort((a, b) => rank(a) - rank(b));
  const letterOf = new Map(unitNames.map((u, i) => [u, LETTERS[i] ?? "?"]));
  const unitOf = (it: ReportItem) => it.unit.trim() || "단원 미정";

  const uStat = new Map(unitNames.map((u) => [u, { asked: 0, missed: 0 }]));
  const tStat = new Map<string, { unit: string; asked: number; missed: number; refs: string[] }>();
  let total = 0, correct = 0, missed = 0, blank = 0, pending = 0;
  const kinds = new Set<string>();

  const outRounds = rounds.map((r) => {
    let score = 0, max = 0, wrong = 0, bl = 0, pend = 0;
    const lostU = new Set<string>();
    const short = r.exam.short || shortSchool(r.exam.school);
    for (const it of [...r.exam.items].sort((a, b) => a.no - b.no)) {
      const v = r.marks[it.id]?.verdict ?? "blank";
      kinds.add(it.kind === "객관식" ? "선택형" : "서답형");
      max += Number(it.points) || 0;
      total++;
      const u = unitOf(it);
      uStat.get(u)!.asked++;
      const tk = it.topic.trim();
      if (tk) {
        const t = tStat.get(tk) ?? { unit: u, asked: 0, missed: 0, refs: [] };
        t.asked++;
        if (lost(v)) { t.missed++; t.refs.push(`${short} ${it.label}`); }
        tStat.set(tk, t);
      }
      if (v === "correct") { correct++; score += Number(it.points) || 0; }
      else if (v === "pending") { pend++; pending++; }
      else {
        missed++;
        uStat.get(u)!.missed++;
        lostU.add(letterOf.get(u)!);
        if (v === "blank") { bl++; blank++; } else wrong++;
      }
    }
    return { id: r.exam.id, title: examTitle(r.exam), score: Math.round(score * 100) / 100, max: Math.round(max * 100) / 100, n: r.exam.items.length, wrong, blank: bl, pending: pend, lost: [...lostU].sort() };
  });

  const units = unitNames
    .map((u) => { const s = uStat.get(u)!; return { letter: letterOf.get(u)!, name: u, asked: s.asked, missed: s.missed, rate: s.asked ? s.missed / s.asked : 0, focus: false }; })
    .sort((a, b) => b.rate - a.rate || b.missed - a.missed || a.letter.localeCompare(b.letter));
  units.filter((u) => u.asked >= 3 && u.missed > 0).slice(0, 3).forEach((u) => (u.focus = true));

  const topics = [...tStat.entries()]
    .filter(([, t]) => t.missed >= 2)
    .map(([name, t]) => ({ name, unit: t.unit, missed: t.missed, asked: t.asked, refs: t.refs }))
    .sort((a, b) => b.missed - a.missed || b.missed / b.asked - a.missed / a.asked || a.name.localeCompare(b.name, "ko"));

  // 결과 요약 — 양식의 네 문장 그대로. 단정하지 않고 센 것만 말한다.
  const summary: { t: string; b?: boolean }[] = [];
  const n = rounds.length;
  if (missed === 0) summary.push({ t: `기출 ${n}회 ${total}문항을 모두 맞혔습니다.` });
  else summary.push({ t: `기출 ${n}회 ${total}문항 중 ${missed}문항을 틀렸습니다${blank ? `(무응답 ${blank}문항 포함)` : ""}.` });
  const focus = units.filter((u) => u.focus);
  if (focus.length) {
    summary.push({ t: ` 오답 비율이 가장 높은 단원은 ${focus.map((u, i) => `${u.name}(${u.asked}문항 중 ${u.missed}문항)${i === focus.length - 1 ? "" : ", "}`).join("")}입니다.` });
  }
  const low = units.filter((u) => u.rate <= 0.15 && !u.focus && u.name !== "단원 미정").sort((a, b) => a.letter.localeCompare(b.letter));
  if (low.length && missed > 0) summary.push({ t: ` ${low.map((u) => u.name).join(", ")} 단원은 오답이 15% 이하입니다.` });
  if (topics.length) {
    const t = topics[0];
    // 굵게는 유형 이름만, 조사는 보통 굵기(양식 그대로)
    summary.push({ t: " 가장 자주 틀린 유형은 " }, { t: t.name, b: true }, { t: `${josa(t.name, ["으로", "로"]).slice(t.name.length)}, ${t.asked}회 출제 중 ${t.missed}회 틀렸습니다.` });
  }

  return {
    rounds: outRounds,
    total,
    correct,
    missed,
    blank,
    pending,
    kinds: ["선택형", "서답형"].filter((k) => kinds.has(k)).join("·"),
    units,
    topics,
    summary,
  };
}

export { pct };
