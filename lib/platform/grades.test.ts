import { describe, expect, it } from "vitest";
import { pickGrade, splitGrade } from "./grades";

describe("splitGrade", () => {
  it("한 칸에 적힌 학년·학교를 나눈다", () => {
    expect(splitGrade("고1 · 만수고", "")).toEqual({ grade: "고1", school: "만수고" });
    expect(splitGrade("중 2 만수중", "")).toEqual({ grade: "중2", school: "만수중" });
    expect(splitGrade("고2학년", "")).toEqual({ grade: "고2", school: "" });
  });
  it("학교 칸이 이미 있으면 그대로 둔다", () => {
    expect(splitGrade("고1", "만수고")).toEqual({ grade: "고1", school: "만수고" });
  });
  it("학년 꼴이 아니면 손대지 않는다", () => {
    expect(splitGrade("재수", "")).toEqual({ grade: "재수", school: "" });
    expect(splitGrade("초2", "")).toEqual({ grade: "초2", school: "" });
  });
});

describe("pickGrade", () => {
  it("목록의 학년과 빈 값만 받는다", () => {
    expect(pickGrade("고3")).toBe("고3");
    expect(pickGrade("")).toBe("");
    expect(pickGrade("대1")).toBeNull();
    expect(pickGrade("재수", "재수")).toBe("재수");
  });
});
