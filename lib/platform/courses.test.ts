import { describe, expect, it } from "vitest";
import { courseOrder, pickCourse, schoolOf } from "./courses";

describe("과정", () => {
  it("중등이 먼저, 고등은 과목 순서대로", () => {
    expect(["대수", "공통수학1", "중2-1", "옛책"].sort(courseOrder)).toEqual(["중2-1", "공통수학1", "대수", "옛책"]);
  });
  it("학교급", () => {
    expect(schoolOf("중3-2")).toBe("중");
    expect(schoolOf("기하")).toBe("고");
    expect(schoolOf("없는 과목")).toBeNull();
  });
  it("고른 과정이 없으면 자료가 있는 첫 과정", () => {
    expect(pickCourse(undefined, ["대수", "공통수학1"])).toBe("공통수학1");
    expect(pickCourse("미적분Ⅰ", ["공통수학1"])).toBe("미적분Ⅰ");
    expect(pickCourse("아무거나", [])).toBe("공통수학1");
  });
});
