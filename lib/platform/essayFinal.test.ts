import { describe, expect, it } from "vitest";
import { finalKind } from "./essay";
import { grade } from "./grading";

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
});
