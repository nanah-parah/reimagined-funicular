import { describe, expect, it } from "vitest";
import { bookRun, isAutoMast, mastDefaults, paginate, splitOf, pickOwn, pickTwins, type PoolItem } from "./worksheet";

describe("paginate", () => {
  it("기본형: 왼쪽 단 위→아래 01·02·03, 오른쪽 04·05·06", () => {
    const p = paginate([1, 2, 3, 4, 5, 6, 7], "basic");
    expect(p).toHaveLength(2);
    expect(p[0].columns).toEqual([[1, 2, 3], [4, 5, 6]]);
    expect(p[1]).toEqual({ columns: [[7], []], first: 7 });
  });
  it("연산형: 3단 × 3행, 단을 먼저 채운다", () => {
    expect(paginate([1, 2, 3, 4, 5, 6, 7, 8, 9], "drill")[0].columns).toEqual([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
  });
  it("리빌드: 왼쪽 ORIGIN·STEP0, 오른쪽 STEP1·STEP2", () => {
    expect(paginate(["O", "0", "1", "2"], "rebuild")[0].columns).toEqual([["O", "0"], ["1", "2"]]);
  });
  it("서술형: 한 단에 셋", () => {
    expect(paginate([1, 2, 3, 4], "essay").map((x) => x.columns)).toEqual([[[1, 2, 3]], [[4]]]);
  });
  it("나눔: 서술형 2, 연산형 4, 리빌드 2", () => {
    expect(paginate([1, 2, 3], "essay", 2).map((x) => x.columns)).toEqual([[[1, 2]], [[3]]]);
    expect(paginate([1, 2, 3, 4, 5], "drill", 4)[0].columns).toEqual([[1, 2], [3, 4]]);
    expect(paginate(["O", "0", "1", "2"], "rebuild", 2).map((x) => x.columns)).toEqual([[["O"], ["0"]], [["1"], ["2"]]]);
  });
  it("나눔 기본: 새 학습지와 예전 학습지", () => {
    expect(splitOf("basic", "", true)).toBe(4);
    expect(splitOf("essay", "", true)).toBe(2);
    expect(splitOf("basic", null)).toBe(6);
    expect(splitOf("drill", null)).toBe(9);
    expect(splitOf("essay", 9, true)).toBe(2);
  });
});

describe("mastDefaults", () => {
  it("문항 수가 리드 문장에 들어간다", () => {
    expect(mastDefaults("basic", 6).lead).toBe("six questions, one evening.");
    expect(mastDefaults("drill", 9).lead).toBe("nine, before the bell.");
  });
});

const pool: PoolItem[] = [
  { id: "b0", code: "P1-03-B", step: 0, seq: "T001" },
  { id: "b0b", code: "P1-03-B", step: 0, seq: "T002" },
  { id: "b1", code: "P1-03-B", step: 1, seq: "T003" },
  { id: "d0", code: "P1-03-D", step: 0, seq: "T004" },
  { id: "e1", code: "P1-03-B", step: null, seq: "0322" },
  { id: "e2", code: "P1-03-B", step: null, seq: "0305" },
];

describe("pickTwins", () => {
  it("유형순으로 유형×단계 하나씩, 안 푼 것 먼저, 없는 칸은 missing", () => {
    const r = pickTwins(["P1-03-B", "P1-03-D"], [0, 1], pool, new Set(["b0"]), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["b0b", "b1", "d0"]);
    expect(r.picks[0].label).toBe("STEP 0 숫자");
    expect(r.missing).toEqual([{ code: "P1-03-D", step: 1 }]);
  });
  it("STEP마다 정한 수만큼 — 은행에 없으면 있는 만큼", () => {
    const r = pickTwins(["P1-03-B"], [0], pool, new Set(), "type", 1, [2, 0, 0, 0]);
    expect(r.picks.map((p) => p.itemId)).toEqual(["b0", "b0b"]);
    expect(pickTwins(["P1-03-B"], [1], pool, new Set(), "type", 1, 3).picks).toHaveLength(1);
  });
  it("섞기는 같은 시드면 같은 순서", () => {
    const a = pickTwins(["P1-03-B", "P1-03-D"], [0, 1], pool, new Set(), "mix", 7).picks.map((p) => p.itemId);
    const b = pickTwins(["P1-03-B", "P1-03-D"], [0, 1], pool, new Set(), "mix", 7).picks.map((p) => p.itemId);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(["b0", "b1", "d0"]);
  });
});

describe("pickOwn", () => {
  it("유형마다 n문항, 교재 순서", () => {
    const r = pickOwn(["P1-03-B", "P1-03-J"], 2, pool, new Set(), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["e2", "e1"]);
    expect(r.missing).toEqual([{ code: "P1-03-J", step: -1 }]);
  });
});

describe("bookRun", () => {
  it("같은 코드가 이어지는 첫 묶음", () => {
    const items = [
      { seq: "0256", code: "P1-03-I" },
      { seq: "0257", code: "P1-03-J" },
      { seq: "0258", code: "P1-03-J" },
      { seq: "0263", code: "P1-03-J" },
      { seq: "0264", code: "P1-03-F" },
      { seq: "0281", code: "P1-03-J" },
    ];
    expect(bookRun(items, "P1-03-J")).toEqual({ from: "0257", to: "0263", count: 3 });
    expect(bookRun(items, "P1-04-A")).toBeNull();
  });
});

describe("isAutoMast", () => {
  it("자동 문안은 알아보고, 고친 문안은 그대로 둔다", () => {
    expect(isAutoMast("basic", "note", "기본형 · 0문항")).toBe(true);
    expect(isAutoMast("essay", "note", "3문항 · 30점")).toBe(true);
    expect(isAutoMast("rebuild", "note", "원 문항 + 쌍둥이 3")).toBe(true);
    expect(isAutoMast("basic", "note", "1학기 중간 대비")).toBe(false);
    expect(isAutoMast("basic", "lead", "six questions, one evening.")).toBe(true);
    expect(isAutoMast("basic", "lead", "three questions, one evening.")).toBe(true);
    expect(isAutoMast("basic", "lead", "before the test.")).toBe(false);
  });
});
