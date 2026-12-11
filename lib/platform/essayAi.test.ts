import { describe, expect, it } from "vitest";
import { finalKind, photoSheet } from "./essay";
import { grade } from "./grading";
import { itemText, mediaType, readResult } from "./essayAiPrompt";

describe("교재 서술형 — 최종 답으로 채점", () => {
  it("서술형이면 정답 생김새로 꼴을 고른다", () => {
    expect(finalKind("서술형", "12")).toBe("수");
    expect(finalKind("서술형", "-3/4")).toBe("수");
    expect(finalKind("서술형", "1, 3")).toBe("여러 답");
    expect(finalKind("서술형", "x^2+2x+1")).toBe("식");
  });
  it("꼴이 적혀 있으면 그대로", () => {
    expect(finalKind("분수", "1/2")).toBe("분수");
    expect(finalKind("객관식", "③")).toBe("객관식");
  });
  it("서술형 숫자 답은 바로 맞음·틀림", () => {
    expect(grade(finalKind("서술형", "12"), "12", "12")).toBe("correct");
    expect(grade(finalKind("서술형", "12"), "12", "13")).toBe("wrong");
  });
  it("사진은 서술형 학습지에서만", () => {
    expect(photoSheet("essay")).toBe(true);
    expect(photoSheet("basic")).toBe(false);
    expect(photoSheet(null)).toBe(false);
  });
});

describe("Claude 1차 채점 — 받은 답 다듬기", () => {
  it("단계 점수를 배점 안으로 자르고 0.5 단위로", () => {
    const r = readResult(JSON.stringify({ read_answer: "x=2", step_scores: [5, 2.3, -1], verdict: "wrong", note: "둘째 줄 부호" }), [4, 4, 2]);
    expect(r).toEqual({ verdict: "wrong", stepScores: [4, 2.5, 0], score: 6.5, readAnswer: "x=2", note: "둘째 줄 부호" });
  });
  it("단계 수가 모자라면 0으로 채운다", () => {
    expect(readResult(JSON.stringify({ read_answer: "", step_scores: [4], verdict: "unsure", note: "" }), [4, 4, 2])?.stepScores).toEqual([4, 0, 0]);
  });
  it("배점이 없으면 점수 없이 판정만", () => {
    const r = readResult(JSON.stringify({ read_answer: "7", step_scores: [3], verdict: "correct", note: "맞습니다" }), []);
    expect(r?.score).toBeNull();
    expect(r?.stepScores).toEqual([]);
    expect(r?.verdict).toBe("correct");
  });
  it("모르는 판정은 보류, 깨진 JSON은 null", () => {
    expect(readResult(JSON.stringify({ verdict: "maybe" }), [])?.verdict).toBe("unsure");
    expect(readResult("{not json", [])).toBeNull();
  });
  it("보내는 글에 정답·배점·해설이 들어가고, 사진 자리표시는 빠진다", () => {
    const t = itemText({ body: "$x^2=4$ 의 양수 근", answer: "2", steps: [4, 4, 2], teacherSol: "인수분해", submitted: "(풀이 사진)" });
    expect(t).toContain("## 정답\n2");
    expect(t).toContain("4·4·2 (모두 10점, 3단계)");
    expect(t).toContain("## 선생님용 해설\n인수분해");
    expect(t).not.toContain("따로 적은 최종 답");
  });
  it("확장자로 사진 형식", () => {
    expect(mediaType("a/b/1.png")).toBe("image/png");
    expect(mediaType("a/b/1.jpg")).toBe("image/jpeg");
  });
});
