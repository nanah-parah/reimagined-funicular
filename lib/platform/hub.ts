// 학생 한 명의 집(Students) — 매쓰플랫 「수업 › 학생」의 탭 여섯을 파라 데이터로.
// 학습내역 · 오늘의 학습 · 유형분석 · 학습지 · 교재 · 보고서. 여기는 순수 함수만.
import type { Verdict } from "./grading";
import { itemState } from "./progress";
import { kstDay } from "./ledger";

export const TABS = [
  { key: "history", label: "학습내역" },
  { key: "today", label: "오늘의 학습" },
  { key: "types", label: "유형분석" },
  { key: "mistakes", label: "실수 지도" },
  { key: "sheets", label: "학습지" },
  { key: "books", label: "교재" },
  { key: "reports", label: "보고서" },
] as const;
export type Tab = (typeof TABS)[number]["key"];
export const tabOf = (v: string | undefined): Tab => (TABS.some((t) => t.key === v) ? (v as Tab) : "history");

// 시도 한 줄 — 어느 책·학습지의 어느 문항인지와 함께
export type HubAttempt = {
  item_id: string;
  verdict: Verdict;
  created_at: string;
  code: string;
  twin_step: number | null;
  textbook_id: string;
  book: string; // 교재 이름
  seq: string;
  round: number; // 몇 회독째에 놓은 답인지(학습지·오답 계단은 1)
};

// 회차를 붙인 문항 열쇠. 1회독은 문항 id 그대로, 2회독부터 "2:id".
// 2회독은 1회독에서 맞힌 문항도 다시 풀기 때문에, 진행은 회차마다 따로 센다.
export const roundKey = (itemId: string, round = 1) => (round > 1 ? `${round}:${itemId}` : itemId);

// 시도들을 문항(과 회차)마다 오래된 순 판정으로 모은다.
export function verdictsByRound(rows: { item_id: string; verdict: Verdict; created_at: string; round?: number | null }[]): Map<string, Verdict[]> {
  const out = new Map<string, Verdict[]>();
  for (const r of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const k = roundKey(r.item_id, r.round ?? 1);
    out.set(k, [...(out.get(k) ?? []), r.verdict]);
  }
  return out;
}

export type Lane = "sheet" | "book" | "rebuild";
export const LANE_LABEL: Record<Lane, string> = { sheet: "학습지", book: "교재", rebuild: "오답 계단" };

// 문항마다 첫 시도로 갈래와 정답을 본다. 쌍둥이(twin_step 있음)는 오답 계단, 학습지 문항은 학습지, 나머지는 교재.
export function laneStats(rows: HubAttempt[], sheetItems: Set<string>): Record<Lane, { items: number; first: number; rate: number }> {
  const by = new Map<string, { lane: Lane; v: Verdict[] }>();
  for (const r of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const lane: Lane = r.twin_step !== null ? "rebuild" : sheetItems.has(r.item_id) ? "sheet" : "book";
    const e = by.get(r.item_id) ?? { lane, v: [] };
    e.v.push(r.verdict);
    by.set(r.item_id, e);
  }
  const out: Record<Lane, { items: number; first: number; rate: number }> = {
    sheet: { items: 0, first: 0, rate: 0 },
    book: { items: 0, first: 0, rate: 0 },
    rebuild: { items: 0, first: 0, rate: 0 },
  };
  for (const e of by.values()) {
    if (e.v[0] === "pending") continue;
    out[e.lane].items += 1;
    if (e.v[0] === "correct") out[e.lane].first += 1;
  }
  for (const k of Object.keys(out) as Lane[]) out[k].rate = out[k].items ? Math.round((out[k].first / out[k].items) * 100) : 0;
  return out;
}

// 하루치 — 책(또는 학습지)마다 몇 문항, 그중 맞힌 것
export function dayLines(rows: HubAttempt[], day: string, sheetOf: Map<string, string>) {
  const by = new Map<string, { label: string; items: Set<string>; right: Set<string>; pending: Set<string>; from: string; to: string }>();
  for (const r of rows) {
    if (kstDay(r.created_at) !== day) continue;
    const label = sheetOf.get(r.item_id) ?? r.book;
    const e = by.get(label) ?? { label, items: new Set(), right: new Set(), pending: new Set(), from: r.seq, to: r.seq };
    e.items.add(r.item_id);
    if (r.verdict === "correct") e.right.add(r.item_id);
    if (r.verdict === "pending") e.pending.add(r.item_id);
    if (r.seq && (!e.from || r.seq < e.from)) e.from = r.seq;
    if (r.seq && r.seq > e.to) e.to = r.seq;
    by.set(label, e);
  }
  return [...by.values()].map((e) => ({ label: e.label, items: e.items.size, right: e.right.size, pending: e.pending.size, from: e.from, to: e.to }));
}

// 답을 놓은 날들(최근 먼저)
export function activeDays(rows: HubAttempt[]): string[] {
  return [...new Set(rows.map((r) => kstDay(r.created_at)))].sort().reverse();
}

// 출제(교재 × 회차)마다 최근진도 — 그 회차에 학생이 답을 놓은 가장 뒤 번호. 열쇠는 "교재id#회차".
export const issueKey = (textbookId: string, round: number) => `${textbookId}#${round}`;
export function lastSeqByIssue(rows: HubAttempt[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    if (r.twin_step !== null || !r.textbook_id) continue;
    const k = issueKey(r.textbook_id, r.round);
    const cur = out.get(k);
    if (!cur || r.seq > cur) out.set(k, r.seq);
  }
  return out;
}

// 과제 한 건의 진행 — 놓은 문항과 첫 시도 정답
export function progressOf(itemIds: string[], verdicts: Map<string, Verdict[]>, round = 1) {
  let done = 0, first = 0, decided = 0;
  for (const id of itemIds) {
    const v = verdicts.get(roundKey(id, round)) ?? [];
    const s = itemState(v).state;
    if (s !== "open" && s !== "retry") done += 1;
    if (v.length && v[0] !== "pending") {
      decided += 1;
      if (v[0] === "correct") first += 1;
    }
  }
  return { done, total: itemIds.length, rate: decided ? Math.round((first / decided) * 100) : null };
}

export const shiftDay = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
