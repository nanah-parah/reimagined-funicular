import { describe, expect, it } from "vitest";
import { clampScores, essayVerdict, isEssay, parseSteps, total } from "./essay";

describe("essay", () => {
  it("knows an essay", () => {
    expect(isEssay("서술형", "")).toBe(true);
    expect(isEssay("수", "4·4·2")).toBe(true);
    expect(isEssay("수", "")).toBe(false);
  });
  it("reads step points", () => {
    expect(parseSteps("4·4·2")).toEqual([4, 4, 2]);
    expect(parseSteps("3, 2")).toEqual([3, 2]);
    expect(parseSteps("")).toEqual([]);
    expect(total([4, 4, 2])).toBe(10);
  });
  it("clamps and decides", () => {
    expect(clampScores([4, 4, 2], [5, -1, 2])).toEqual([4, 0, 2]);
    expect(essayVerdict([4, 4, 2], [4, 4, 2], "pending")).toBe("correct");
    expect(essayVerdict([4, 4, 2], [4, 2, 2], "correct")).toBe("wrong");
    expect(essayVerdict([], [], "correct")).toBe("correct");
    expect(essayVerdict([], [], "pending")).toBe("wrong");
  });
});
