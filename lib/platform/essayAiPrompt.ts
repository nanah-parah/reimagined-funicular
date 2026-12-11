// Claude 1차 채점 — 보낼 글과 받은 답을 다루는 순수 함수. 서버 호출은 essayAi.ts 에 있다.
import { clampScores, total } from "./essay";

export type AiVerdict = "correct" | "wrong" | "unsure";

export type AiInput = {
  body: string | null; // 문제 본문($LaTeX$)
  answer: string; // 정답
  steps: number[]; // 단계 배점 4·4·2, 없으면 []
  teacherSol: string | null; // 선생님용 해설
  submitted: string; // 학생이 따로 적은 최종 답
};

export type AiResult = {
  verdict: AiVerdict;
  stepScores: number[];
  score: number | null;
  readAnswer: string;
  note: string;
};

// 바뀌지 않는 앞부분. 매번 같은 글이라 캐시에 남는다.
export const SYSTEM = `당신은 고등학교 수학 학원의 채점 보조입니다. 학생이 손으로 쓴 풀이 사진 한 장을 읽고, 담당 선생님이 확인할 1차 채점 제안을 만듭니다. 이 제안은 학생에게 보이지 않으며, 점수를 확정하는 사람은 선생님입니다.

채점할 때 지킬 것:
- 사진에 실제로 쓰인 것만 근거로 삼습니다. 흐리거나 잘려 읽히지 않는 줄은 짐작해서 채우지 말고 note에 그렇다고 적습니다.
- 단계 배점이 주어지면 단계마다 0부터 그 배점까지 0.5 단위로 점수를 줍니다. 단계의 뜻은 선생님용 해설의 흐름을 따르고, 해설이 없으면 문제를 푸는 자연스러운 순서로 나눕니다.
- 해설과 다른 방법이라도 수학적으로 옳으면 인정합니다. 최종 답이 맞아도 틀린 식이나 근거 없는 비약이 있으면 그 단계에서 깎습니다.
- 단계 배점이 없으면 step_scores는 빈 배열로 둡니다.
- verdict: 최종 답이 맞고 과정에 깎을 곳이 없으면 correct, 분명히 틀린 곳이 있으면 wrong, 사진을 읽기 어렵거나 판단이 서지 않으면 unsure.
- read_answer: 사진에서 읽은 학생의 최종 답을 그대로 적습니다. 찾지 못하면 빈 문자열.
- note: 선생님께 드리는 두세 문장입니다. 몇째 줄에서 무엇이 어긋났는지, 또는 왜 맞다고 보았는지를 합니다체로 씁니다. 수식은 $...$ 로 씁니다.`;

export const SCHEMA = {
  type: "object",
  properties: {
    read_answer: { type: "string" },
    step_scores: { type: "array", items: { type: "number" } },
    verdict: { type: "string", enum: ["correct", "wrong", "unsure"] },
    note: { type: "string" },
  },
  required: ["read_answer", "step_scores", "verdict", "note"],
  additionalProperties: false,
} as const;

// 사진 다음에 붙는 글. 문항마다 달라지는 것만 담는다.
export function itemText(x: AiInput): string {
  const lines = [
    `## 문제\n${x.body?.trim() || "(본문 없음 — 사진과 정답만으로 판단하십시오)"}`,
    `## 정답\n${x.answer.trim() || "(정답 없음)"}`,
    `## 단계 배점\n${x.steps.length ? `${x.steps.join("·")} (모두 ${total(x.steps)}점, ${x.steps.length}단계)` : "없음"}`,
  ];
  if (x.teacherSol?.trim()) lines.push(`## 선생님용 해설\n${x.teacherSol.trim().slice(0, 6000)}`);
  if (x.submitted.trim() && x.submitted !== "(풀이 사진)") lines.push(`## 학생이 따로 적은 최종 답\n${x.submitted.trim()}`);
  lines.push("위 사진이 이 문제에 대한 학생의 풀이입니다. 채점 제안을 주어진 형식으로 내십시오.");
  return lines.join("\n\n");
}

// 받은 JSON을 다듬는다. 단계 수가 다르면 모자란 칸은 0, 넘치는 칸은 버린다. 읽지 못하면 null.
export function readResult(text: string, steps: number[]): AiResult | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { read_answer?: unknown; step_scores?: unknown; verdict?: unknown; note?: unknown };
  const verdict: AiVerdict = r.verdict === "correct" || r.verdict === "wrong" ? r.verdict : "unsure";
  const given = Array.isArray(r.step_scores) ? r.step_scores.map((v) => Math.round(Number(v) * 2) / 2) : [];
  const stepScores = steps.length ? clampScores(steps, given) : [];
  return {
    verdict,
    stepScores,
    score: steps.length ? total(stepScores) : null,
    readAnswer: String(r.read_answer ?? "").slice(0, 200),
    note: String(r.note ?? "").slice(0, 1200),
  };
}

export const mediaType = (path: string) =>
  path.endsWith(".png") ? ("image/png" as const) : path.endsWith(".webp") ? ("image/webp" as const) : ("image/jpeg" as const);
