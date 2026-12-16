import { describe, expect, it } from "vitest";
import { canUseMenu, menuOffFrom } from "./menus";

describe("메뉴 권한", () => {
  it("원장은 언제나 모두", () => {
    expect(canUseMenu("director", ["manage"], "manage")).toBe(true);
  });
  it("비어 있으면 그 역할의 메뉴를 모두 쓴다", () => {
    expect(canUseMenu("teacher", [], "grading")).toBe(true);
    expect(canUseMenu("vice", [], "manage")).toBe(true);
  });
  it("강사 화면에 없는 메뉴는 쓰지 못한다", () => {
    expect(canUseMenu("teacher", [], "manage")).toBe(false);
    expect(canUseMenu("teacher", [], "reports")).toBe(false);
  });
  it("끈 메뉴는 쓰지 못한다", () => {
    expect(canUseMenu("teacher", ["grading"], "grading")).toBe(false);
    expect(canUseMenu("student", [], "students")).toBe(false);
  });
  it("체크하지 않은 것만 끈다", () => {
    expect(menuOffFrom("teacher", ["students", "worksheets", "exams", "library"])).toEqual(["grading", "attendance"]);
    expect(menuOffFrom("vice", ["students", "textbooks", "worksheets", "exams", "grading", "reports", "library", "attendance", "manage"])).toEqual([]);
  });
});
