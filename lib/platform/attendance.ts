// 출결 — 매쓰플랫의 등원·하원 두 상태에 결석과 메모를 더한 것. 여기는 순수 함수만.
// 반의 수업 시간(schedule)은 "화·목 16:30" 같은 글이라 요일과 시각만 읽어 낸다.

export type Mark = { in_at: string | null; out_at: string | null; absent: boolean; memo: string };
export type State = "none" | "in" | "out" | "absent";

export const stateOf = (m: Mark | undefined): State => (!m ? "none" : m.absent ? "absent" : m.out_at ? "out" : m.in_at ? "in" : "none");
export const STATE_LABEL: Record<State, string> = { none: "미처리", in: "등원", out: "하원", absent: "결석" };

const DAYS = "일월화수목금토";

// "화·목 16:30", "월수금 19:00-21:00", "토 10시" → 요일(0=일)과 첫 시각
export function parseSchedule(s: string): { days: number[]; time: string | null } {
  const days = [...new Set((s.replace(/요일/g, "").match(/[일월화수목금토]/g) ?? []).map((c) => DAYS.indexOf(c)))]
    .filter((d) => d >= 0)
    .sort();
  const m = s.match(/(\d{1,2})(?::(\d{2})|시(?:\s*(\d{1,2})분)?)/);
  const time = m ? `${m[1].padStart(2, "0")}:${(m[2] ?? m[3] ?? "00").padStart(2, "0")}` : null;
  return { days, time };
}

// 날짜 "2026-12-11"의 요일
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const dayLabel = (day: string) => `${Number(day.slice(5, 7))}.${Number(day.slice(8, 10))} ${DAYS[weekday(day)]}`;
export const meetsOn = (schedule: string, day: string) => parseSchedule(schedule).days.includes(weekday(day));

// 한국 시각 "HH:MM"
export const kstTime = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(11, 16) : "");
// 그날 한국 시각 HH:MM 을 ISO 로
export const atKst = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+09:00`).toISOString();

// 수업 시작보다 늦게 왔는가(분). 시각이 없으면 null
export function lateBy(inAt: string | null, day: string, start: string | null): number | null {
  if (!inAt || !start) return null;
  const diff = Math.round((new Date(inAt).getTime() - new Date(atKst(day, start)).getTime()) / 60000);
  return diff > 0 ? diff : null;
}

// 수업 있는 날에만 늦음을 본다
export const lateOn = (inAt: string | null, day: string, schedule: string) =>
  meetsOn(schedule, day) ? lateBy(inAt, day, parseSchedule(schedule).time) : null;

// 그 달의 날짜들
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

// 한 달 표의 한 칸 글자
export const CELL: Record<State, string> = { none: "", in: "○", out: "●", absent: "×" };

// 한 달 셈: 등원한 날(하원 포함), 결석, 늦은 날
export function monthCount(marks: (Mark & { day: string })[], schedule: string) {
  let came = 0, absent = 0, late = 0;
  for (const m of marks) {
    const s = stateOf(m);
    if (s === "absent") absent += 1;
    else if (s === "in" || s === "out") {
      came += 1;
      if (lateOn(m.in_at, m.day, schedule)) late += 1;
    }
  }
  return { came, absent, late };
}

// 내려받기(CSV) — 엑셀에서 한글이 깨지지 않게 BOM 을 앞에
export function toCsv(rows: string[][]): string {
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "﻿" + rows.map((r) => r.map(q).join(",")).join("\r\n");
}
