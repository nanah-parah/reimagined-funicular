// 서술형 — 단계 배점과 채점. 순수 함수만.
import type { Verdict } from "./grading";

export const isEssay = (kind: string, stepPoints: string | null | undefined) => kind === "서술형" || Boolean(stepPoints?.trim());

// "4·4·2", "4,4,2", "4 4 2" → [4, 4, 2]
export function parseSteps(raw: string | null | undefined): number[] {
  return (raw ?? "")
    .split(/[·,\s/]+/)
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export const total = (steps: number[]) => steps.reduce((a, b) => a + b, 0);

// 선생님이 매긴 단계 점수. 각 단계는 0..배점으로 자른다.
export function clampScores(steps: number[], given: number[]): number[] {
  return steps.map((max, i) => Math.min(max, Math.max(0, Number.isFinite(given[i]) ? given[i] : 0)));
}

// 다 맞으면 맞음, 아니면 틀림(한 번 더 쓸 수 있다). 배점이 없으면 선생님이 고른 판정 그대로.
export function essayVerdict(steps: number[], scores: number[], chosen: Verdict): Verdict {
  if (steps.length === 0) return chosen === "pending" ? "wrong" : chosen;
  return total(scores) >= total(steps) ? "correct" : "wrong";
}

export const joinScores = (s: number[]) => s.join("·");
