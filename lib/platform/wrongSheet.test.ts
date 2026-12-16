import { describe, expect, it } from "vitest";
import { wayOf, wrongPicks } from "./wrongSheet";

const pool = [
  { id: "t0a", code: "P1", step: 0, seq: "1" },
  { id: "t0b", code: "P1", step: 0, seq: "2" },
  { id: "t1a", code: "P1", step: 1, seq: "3" },
  { id: "u0", code: "P2", step: 0, seq: "1" },
];
const wrong = [
  { id: "a1", code: "P1" },
  { id: "a2", code: "P1" },
  { id: "b1", code: "P3" },
];

describe("wrongPicks", () => {
  it("그대로는 틀린 문항만", () => {
    const r = wrongPicks(wrong, "same", [0], 0, pool, new Set(), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["a1", "a2", "b1"]);
  });
  it("쌍둥이는 같은 유형이 두 번 틀려도 다른 쌍둥이를, 없으면 원래 문항", () => {
    const r = wrongPicks(wrong, "twin", [0], 0, pool, new Set(), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["t0a", "t0b", "b1"]);
    expect(r.fallback).toEqual(["P3"]);
  });
  it("그대로 + 쌍둥이는 A 바로 뒤에 A′, 안 푼 쌍둥이 먼저", () => {
    const r = wrongPicks(wrong.slice(0, 1), "both", [0, 1], 0, pool, new Set(["t0a"]), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["a1", "t0b", "t1a"]);
  });
  it("유형별 최대 문제 수", () => {
    const r = wrongPicks(wrong, "both", [0], 2, pool, new Set(), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["a1", "t0a", "b1"]);
    expect(r.capped).toBe(2);
  });
  it("틀린 문항을 본뜬 쌍둥이가 있으면 그것을 먼저(안 푼 것 중에서)", () => {
    const own = [...pool, { id: "o0", code: "P1", step: 0, seq: "9", twinOf: "a2" }, { id: "o1", code: "P1", step: 1, seq: "9", twinOf: "a2" }];
    const r = wrongPicks([{ id: "a2", code: "P1" }], "twin", [0, 1], 0, own, new Set(), "type");
    expect(r.picks.map((p) => p.itemId)).toEqual(["o0", "o1"]);
    const seen = wrongPicks([{ id: "a2", code: "P1" }], "twin", [0], 0, own, new Set(["o0"]), "type");
    expect(seen.picks.map((p) => p.itemId)).toEqual(["t0a"]);
  });
  it("방식 읽기", () => {
    expect(wayOf("same")).toBe("same");
    expect(wayOf("x")).toBe("twin");
  });
});
