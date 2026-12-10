// 한 문항에 대한 학생의 상태. 시도는 두 번까지(캔버스: "남은 시도 1").
import type { Verdict } from "./grading";

export const MAX_TRIES = 2;

export type ItemState = "open" | "correct" | "retry" | "wrong" | "pending";

export function itemState(verdicts: Verdict[]): { state: ItemState; tries: number } {
  const tries = verdicts.length;
  if (verdicts.includes("correct")) return { state: "correct", tries };
  if (verdicts.includes("pending")) return { state: "pending", tries };
  if (tries === 0) return { state: "open", tries };
  return { state: tries >= MAX_TRIES ? "wrong" : "retry", tries };
}

// 더 놓을 수 있는가
export function canSubmit(state: ItemState): boolean {
  return state === "open" || state === "retry";
}

// 범위 안의 번호인가 — 네 자리 번호의 문자열 비교
export function inRange(seq: string, from: string, to: string): boolean {
  return seq >= from && seq <= to;
}
