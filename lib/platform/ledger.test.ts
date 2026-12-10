import { describe, expect, it } from "vitest";
import { buildLedger, callName, kstDay, observations, prevPeriod, type LedgerAttempt } from "./ledger";

const types = new Map([
  ["P1-03-B", { name: "일차식으로 나눈 나머지", unit: "03 나머지 정리" }],
  ["P1-03-D", { name: "이차식으로 나눈 나머지", unit: "03 나머지 정리" }],
]);
const at = (item: string, v: "correct" | "wrong" | "pending", t: string, code = "P1-03-B", twin: number | null = null): LedgerAttempt => ({ item_id: item, verdict: v, created_at: t, code, twin_step: twin });

describe("ledger", () => {
  it("uses Korean time for days and months", () => {
    expect(kstDay("2026-11-30T16:00:00Z")).toBe("2026-12-01");
    expect(prevPeriod("2026-01")).toBe("2025-12");
  });
  it("counts first try, final and missed", () => {
    const rows = [
      at("a", "correct", "2026-12-01T10:00:00Z"),
      at("b", "wrong", "2026-12-01T10:00:00Z"), at("b", "correct", "2026-12-01T10:01:00Z"),
      at("c", "wrong", "2026-12-02T10:00:00Z"), at("c", "wrong", "2026-12-02T10:01:00Z"),
      at("d", "pending", "2026-12-03T10:00:00Z"),
      at("e", "correct", "2026-12-03T10:00:00Z", "P1-03-D"), at("f", "correct", "2026-12-03T10:00:00Z", "P1-03-D"), at("g", "correct", "2026-12-03T10:00:00Z", "P1-03-D"),
      at("t", "correct", "2026-12-04T10:00:00Z", "P1-03-B", 2),
      at("z", "correct", "2026-11-04T10:00:00Z"),
    ];
    const l = buildLedger(rows, "2026-12", types);
    expect(l.items).toBe(7);
    expect(l.days).toBe(4);
    expect(l.firstTry).toBe(67); // 4/6
    expect(l.final).toBe(83); // 5/6
    expect(l.missed).toBe(1);
    expect(l.pending).toBe(1);
    expect(l.low.map((x) => x.code)).toEqual(["P1-03-B"]);
    expect(l.full.map((x) => x.code)).toEqual(["P1-03-D"]);
    expect(l.rebuilt).toBe(1);
    expect(l.prev).toEqual({ items: 1, firstTry: 100 });
    const text = observations(l, "김서연", "parent").join("\n");
    expect(text).toContain("김서연 학생은 4일 동안 7문항");
    expect(text).toContain("같은 단원의 이차식으로 나눈 나머지는 모두 맞혔습니다");
    expect(text).not.toMatch(/충분히|결정적|무기/);
  });
  it("calls by name", () => {
    expect(callName("김서연", "student")).toBe("서연이는");
    expect(callName("이준", "both")).toBe("준이는");
    expect(callName("박지민", "student")).toBe("지민이는");
    expect(callName("최하나", "student")).toBe("하나는");
  });
});
