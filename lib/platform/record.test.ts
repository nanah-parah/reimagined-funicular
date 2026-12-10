import { describe, expect, it } from "vitest";
import { dayStrip, splitCode, typeMarks } from "./record";

describe("기록", () => {
  it("31일 띠는 오늘로 끝난다(서울 날짜)", () => {
    const today = new Date("2026-12-10T15:30:00Z"); // 서울 12.11 00:30
    const s = dayStrip(["2026-12-10T15:10:00Z", "2026-12-01T03:00:00Z"], today);
    expect(s).toHaveLength(31);
    expect(s[30]).toEqual({ day: "2026-12-11", placed: true });
    expect(s[0].day).toBe("2026-11-11");
    expect(s.find((d) => d.day === "2026-12-01")?.placed).toBe(true);
    expect(s.filter((d) => d.placed)).toHaveLength(2);
  });
  it("유형 표시", () => {
    const m = typeMarks([
      { item_id: "a", code: "P1-03-A", verdict: "correct" },
      { item_id: "b", code: "P1-03-J", verdict: "wrong" },
      { item_id: "b", code: "P1-03-J", verdict: "wrong" },
      { item_id: "c", code: "P1-03-J", verdict: "correct" },
      { item_id: "d", code: "P1-03-C", verdict: "wrong" },
    ]);
    expect(m.get("P1-03-A")).toBe("solid");
    expect(m.get("P1-03-J")).toBe("climbing");
    expect(m.get("P1-03-C")).toBeUndefined();
  });
  it("코드 나누기", () => {
    expect(splitCode("P1-03-J")).toEqual({ unit: "P1-03", mark: "J" });
  });
});
