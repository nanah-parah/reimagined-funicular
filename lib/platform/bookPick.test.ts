import { describe, expect, it } from "vitest";
import { bookGroups, bookPicks } from "./worksheet";

describe("번호로 고르기 — 묶음", () => {
  it("STEP1 01 꼴은 앞 낱말로 묶고 책 순서대로", () => {
    const u = bookGroups([
      { seq: "0102", book_no: "STEP1 02", part: "01 다항식", parah_code: "A" },
      { seq: "0101", book_no: "STEP1 01", part: "01 다항식", parah_code: "A" },
      { seq: "0121", book_no: "STEP2 01", part: "01 다항식", parah_code: "B" },
    ]);
    expect(u).toHaveLength(1);
    expect(u[0].groups.map((g) => [g.label, g.items.map((i) => i.no)])).toEqual([["STEP1", ["01", "02"]], ["STEP2", ["01"]]]);
  });
  it("번호만 있으면 50개씩", () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ seq: String(i + 1).padStart(4, "0"), book_no: String(i + 1).padStart(4, "0"), part: "Ⅰ", parah_code: "" }));
    expect(bookGroups(rows)[0].groups.map((g) => g.label)).toEqual(["0001–0050", "0051–0060"]);
  });
});

describe("번호로 고르기 — 학습지 문항", () => {
  const chosen = [
    { id: "o1", code: "A", seq: "0101", kind: "수" },
    { id: "o2", code: "A", seq: "0102", kind: "객관식" },
  ];
  const pool = [
    { id: "t0", code: "A", seq: "T0", kind: "수", step: 0 },
    { id: "t1", code: "A", seq: "T1", kind: "수", step: 1 },
    { id: "t2", code: "A", seq: "T2", kind: "객관식", step: 0 },
  ];
  const base = { keep: true, twins: 0, qtype: "all" as const, fresh: false, cap: 0, order: "type" as const, seed: 1 };
  it("원문항만", () => expect(bookPicks(chosen, pool, new Set(), base).map((p) => p.itemId)).toEqual(["o1", "o2"]));
  it("문항마다 쌍둥이 하나, 겹치지 않게", () =>
    expect(bookPicks(chosen, pool, new Set(), { ...base, twins: 1 }).map((p) => p.itemId)).toEqual(["o1", "t0", "o2", "t2"]));
  it("쌍둥이만, 주관식만", () =>
    expect(bookPicks(chosen, pool, new Set(), { ...base, keep: false, twins: 2, qtype: "sa" }).map((p) => p.itemId)).toEqual(["t0", "t1"]));
  it("이미 푼 것 빼기와 유형별 최대", () => {
    expect(bookPicks(chosen, pool, new Set(["o1"]), { ...base, fresh: true }).map((p) => p.itemId)).toEqual(["o2"]);
    expect(bookPicks(chosen, pool, new Set(), { ...base, twins: 1, cap: 3 })).toHaveLength(3);
  });
});
