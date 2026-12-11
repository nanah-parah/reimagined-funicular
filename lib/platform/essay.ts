// 서술형 — 단계 배점과 채점. 순수 함수만.
import { toNumber, type Verdict } from "./grading";
import { parseRange } from "./range";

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

// 사진과 선생님 채점은 서술형으로 만든 학습지에서만. 교재 숙제와 다른 학습지의 서술형은 최종 답으로 채점한다.
export const photoSheet = (form: string | null | undefined) => form === "essay";

// 서술형 문항을 최종 답으로 채점할 때 쓸 답의 꼴. 꼴이 따로 적혀 있으면 그대로, '서술형'이면 정답의 생김새로 고른다.
export function finalKind(kind: string, key: string): string {
  if (kind && kind !== "서술형") return kind;
  const k = key.trim();
  if (/[,，]/.test(k)) return "여러 답";
  if (toNumber(k) !== null) return "수";
  if (parseRange(k)) return "범위";
  return "식";
}
