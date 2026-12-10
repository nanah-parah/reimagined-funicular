// 월간 학습 보고서의 숫자(장부)와, 숫자에서 바로 나오는 관찰 문장. 순수 함수만.
// 문장 규격은 parah-report-voice: 쉬운 단어, 측정형, 수치는 처음 한 번, 예측·위로·비유 없음.
// 해석과 통찰은 원장이 쓴다. 여기서는 관찰까지만 만든다.
import type { Verdict } from "./grading";
import { josa } from "./accounts";

export type LedgerAttempt = {
  item_id: string;
  verdict: Verdict;
  created_at: string; // ISO
  code: string;
  twin_step: number | null;
};

export type TypeRate = { code: string; name: string; unit: string; items: number; right: number; rate: number };

export type Ledger = {
  period: string; // 2026-12
  items: number; // 답을 놓은 문항(쌍둥이 제외)
  days: number; // 답을 놓은 날
  firstTry: number; // 첫 시도에 맞힌 비율 %
  final: number; // 두 번째 시도까지 맞힌 비율 %
  missed: number; // 두 번 놓친 문항
  pending: number; // 선생님 확인을 기다리는 문항
  low: TypeRate[]; // 정답률이 낮은 유형 셋(3문항 이상 푼 유형만)
  full: TypeRate[]; // 모두 맞힌 유형(3문항 이상)
  twinsRight: number; // 쌍둥이를 맞힌 수
  rebuilt: number; // STEP 2 쌍둥이를 맞힌 유형 수
  prev: { items: number; firstTry: number } | null;
};

// 한국 시각 기준 날짜와 달
const kst = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString();
export const kstDay = (iso: string) => kst(iso).slice(0, 10);
export const kstMonth = (iso: string) => kst(iso).slice(0, 7);

export function prevPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

function core(rows: LedgerAttempt[], types: Map<string, { name: string; unit: string }>) {
  const own = rows.filter((r) => r.twin_step === null);
  const by = new Map<string, { code: string; v: Verdict[] }>();
  for (const r of [...own].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const e = by.get(r.item_id) ?? { code: r.code, v: [] };
    e.v.push(r.verdict);
    by.set(r.item_id, e);
  }
  const list = [...by.values()];
  const decided = list.filter((e) => !e.v.includes("pending"));
  const first = decided.filter((e) => e.v[0] === "correct").length;
  const final = decided.filter((e) => e.v.slice(0, 2).includes("correct")).length;
  const missed = decided.filter((e) => !e.v.includes("correct") && e.v.length >= 2).length;

  const rate = new Map<string, { items: number; right: number }>();
  for (const e of decided) {
    if (!e.code) continue;
    const t = rate.get(e.code) ?? { items: 0, right: 0 };
    t.items += 1;
    if (e.v[0] === "correct") t.right += 1;
    rate.set(e.code, t);
  }
  const rates: TypeRate[] = [...rate.entries()]
    .filter(([, t]) => t.items >= 3)
    .map(([code, t]) => ({ code, name: types.get(code)?.name ?? "", unit: types.get(code)?.unit ?? "", ...t, rate: pct(t.right, t.items) }));

  const twins = rows.filter((r) => r.twin_step !== null && r.verdict === "correct");
  return {
    items: list.length,
    days: new Set(rows.map((r) => kstDay(r.created_at))).size,
    firstTry: pct(first, decided.length),
    final: pct(final, decided.length),
    missed,
    pending: list.length - decided.length,
    low: rates.filter((r) => r.rate < 100).sort((a, b) => a.rate - b.rate || b.items - a.items).slice(0, 3),
    full: rates.filter((r) => r.rate === 100).sort((a, b) => b.items - a.items),
    twinsRight: new Set(twins.map((r) => r.item_id)).size,
    rebuilt: new Set(twins.filter((r) => r.twin_step === 2).map((r) => r.code)).size,
  };
}

export function buildLedger(all: LedgerAttempt[], period: string, types: Map<string, { name: string; unit: string }>): Ledger {
  const now = core(all.filter((r) => kstMonth(r.created_at) === period), types);
  const before = all.filter((r) => kstMonth(r.created_at) === prevPeriod(period));
  const p = before.length ? core(before, types) : null;
  return { period, ...now, prev: p ? { items: p.items, firstTry: p.firstTry } : null };
}

export type Reader = "parent" | "student" | "both";
export const READER_LABEL: Record<Reader, string> = { parent: "학부모", student: "학생", both: "함께" };

// 호칭: 학부모에게는 "OO 학생은", 학생·함께 읽을 때는 이름으로 "OO이는"
export function callName(full: string, reader: Reader): string {
  const name = full.trim();
  if (reader === "parent") return `${name} 학생은`;
  const given = name.length >= 2 ? name.slice(1) : name;
  const last = given.slice(-1).charCodeAt(0) - 0xac00;
  const batchim = last >= 0 && last <= 11171 && last % 28 !== 0;
  return `${given}${batchim ? "이" : ""}는`;
}

const monthWord = (period: string) => `${Number(period.slice(5, 7))}월`;

// 관찰 문단 셋. 원장이 고치고, 해석·다음에 할 일은 원장이 덧붙인다.
export function observations(l: Ledger, name: string, reader: Reader): string[] {
  const who = callName(name, reader);
  if (l.items === 0) return [`${monthWord(l.period)}에는 앱에 놓은 답이 없습니다. 이 달의 기록은 수업에서 본 것으로 대신합니다.`];
  const out: string[] = [];

  let a = `${monthWord(l.period)}에 ${who} ${l.days}일 동안 ${l.items}문항에 답을 놓았습니다. 처음 시도에서 맞힌 비율은 ${l.firstTry}%이고, 두 번째 시도까지 더하면 ${l.final}%입니다.`;
  if (l.prev && l.prev.items) {
    const d = l.items - l.prev.items;
    const f = l.firstTry - l.prev.firstTry;
    a += ` 지난달과 비교하면 문항 수는 ${d === 0 ? "같고" : `${Math.abs(d)}개 ${d > 0 ? "늘었고" : "줄었고"}`}, 처음 시도의 정답률은 ${f === 0 ? "같습니다" : `${Math.abs(f)}%p ${f > 0 ? "올랐습니다" : "내려갔습니다"}`}.`;
  }
  out.push(a);

  if (l.low.length) {
    const [w, ...rest] = l.low;
    let b = `가장 낮은 유형은 ${w.name || w.code}입니다. ${w.items}문항 가운데 처음에 맞힌 것이 ${w.right}문항입니다.`;
    if (rest.length) b += ` 그다음은 ${rest.map((r) => `${r.name || r.code}(${r.rate}%)`).join(", ")}입니다.`;
    const sameUnit = l.full.filter((f) => f.unit && f.unit === w.unit);
    if (sameUnit.length) {
      const names = `${sameUnit.slice(0, 2).map((f) => f.name || f.code).join(", ")}${sameUnit.length > 2 ? " 등" : ""}`;
      b += ` 같은 단원의 ${josa(names, ["은", "는"])} 모두 맞혔습니다.`;
    }
    out.push(b);
  } else if (l.full.length) {
    out.push(`세 문항 이상 푼 유형 ${l.full.length}개는 처음 시도에서 모두 맞혔습니다.`);
  }

  if (l.missed || l.twinsRight) {
    let c = `두 번 시도해도 놓친 문항은 ${l.missed}개입니다.`;
    if (l.twinsRight) c += ` 오답 다시 풀기에서 쌍둥이 ${l.twinsRight}문항을 맞혔고, ${l.rebuilt ? `${l.rebuilt}개 유형은 STEP 2까지 올라 다시 세웠습니다.` : "STEP 2까지 오른 유형은 아직 없습니다."}`;
    out.push(c);
  }
  return out;
}
