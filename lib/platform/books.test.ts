import { describe, expect, it } from "vitest";
import { unitRuns, volumeOf } from "./books";

describe("한 권으로 합친 교재", () => {
  it("전권이면 과목, 아니면 단원을 붙인다", () => {
    expect(volumeOf({ part: "전권", subject: "공통수학1" })).toBe("공통수학1");
    expect(volumeOf({ part: "Ⅰ 다항식", subject: "공통수학1" })).toBe("Ⅰ 다항식");
    expect(volumeOf(null)).toBe("");
  });
  it("단원마다 번호 범위를 번호 순서로 낸다", () => {
    const r = unitRuns([
      { part: "Ⅱ 방정식과 부등식", seq: "0382" },
      { part: "Ⅰ 다항식", seq: "0002" },
      { part: "Ⅰ 다항식", seq: "0001" },
      { part: "Ⅱ 방정식과 부등식", seq: "1441" },
      { part: "", seq: "9999" },
    ]);
    expect(r).toEqual([
      { part: "Ⅰ 다항식", from: "0001", to: "0002", n: 2 },
      { part: "Ⅱ 방정식과 부등식", from: "0382", to: "1441", n: 2 },
    ]);
  });
});
