// 학생 기록 탭의 계산. 화면과 떼어 두어 시험한다.
import type { Verdict } from "./grading";
import { itemState } from "./progress";

export const seoulDay = (iso: string | Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(typeof iso === "string" ? new Date(iso) : iso);

// 오늘로 끝나는 n일. 각 날에 답을 놓았는지.
export function dayStrip(stamps: string[], today: Date, n = 31): { day: string; placed: boolean }[] {
  const placed = new Set(stamps.map(seoulDay));
  const base = new Date(`${seoulDay(today)}T12:00:00+09:00`);
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(base.getTime() - (n - 1 - k) * 86400000);
    const day = seoulDay(d);
    return { day, placed: placed.has(day) };
  });
}

export type TypeMark = "solid" | "climbing" | "none";

// 유형 하나의 표시: 두 번 놓쳐 오답으로 넘어간 문항이 있으면 "계단 중",
// 그런 문항 없이 맞힌 문항이 있으면 "맞힘", 아니면 "아직".
export function typeMarks(
  attempts: { item_id: string; code: string; verdict: Verdict }[]
): Map<string, TypeMark> {
  const byItem = new Map<string, { code: string; v: Verdict[] }>();
  for (const a of attempts) {
    if (!a.code) continue;
    const e = byItem.get(a.item_id) ?? { code: a.code, v: [] };
    e.v.push(a.verdict);
    byItem.set(a.item_id, e);
  }
  const out = new Map<string, TypeMark>();
  for (const { code, v } of byItem.values()) {
    const s = itemState(v).state;
    const prev = out.get(code) ?? "none";
    if (s === "wrong") out.set(code, "climbing");
    else if (s === "correct" && prev === "none") out.set(code, "solid");
  }
  return out;
}

// P1-03-J → 단원 키 P1-03, 글자 J
export function splitCode(code: string): { unit: string; mark: string } {
  const m = code.match(/^(P\d-\d{2})-([A-Z0-9]+)$/);
  return m ? { unit: m[1], mark: m[2] } : { unit: "", mark: code };
}

// 화면에 보이는 유형 이름: 긴 줄표(—) 대신 가운뎃점
export const typeLabel = (name: string) => name.replace(/\s*[—–]\s*/g, " · ").trim();
