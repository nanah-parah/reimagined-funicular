import { describe, expect, it } from "vitest";
import { arrange } from "./worksheet";

const T = (code: string, step: number | null, id: string, of?: string) => ({ code, step, id, of });
// 유형 순서로 고른 목록: 03-B 셋, 03-D 셋, 04-A 둘
const list = [
  T("P1-03-B", 0, "b0"), T("P1-03-B", 0, "b0x"), T("P1-03-B", 1, "b1"),
  T("P1-03-D", 0, "d0"), T("P1-03-D", 1, "d1"), T("P1-03-D", 1, "d1x"),
  T("P1-04-A", 0, "a0"), T("P1-04-A", 1, "a1"),
];
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
const adjacentSame = (xs: { code: string }[]) => xs.some((x, i) => i > 0 && xs[i - 1].code === x.code);

describe("arrange", () => {
  it("유형순 · 붙여 두기는 그대로", () => {
    expect(ids(arrange(list, { order: "type", lay: "near", seed: 3 }))).toEqual(ids(list));
  });
  it("유형순 · 흩어 두기는 유형 안에서만 STEP을 번갈아", () => {
    const r = arrange(list, { order: "type", lay: "far", seed: 3 });
    expect(ids(r)).toEqual(["b0", "b1", "b0x", "d0", "d1", "d1x", "a0", "a1"]);
  });
  it("넘나들며 섞기 · 흩어 두기: 같은 유형이 연달아 놓이지 않고, 같은 시드면 같은 순서", () => {
    const a = arrange(list, { order: "mixall", lay: "far", seed: 7 });
    expect(adjacentSame(a)).toBe(false);
    expect(ids(a)).toEqual(ids(arrange(list, { order: "mixall", lay: "far", seed: 7 })));
    expect([...ids(a)].sort()).toEqual([...ids(list)].sort());
  });
  it("단원 안 섞기: 소단원 차례는 그대로", () => {
    const r = arrange(list, { order: "mix", lay: "far", seed: 5 });
    expect(r.slice(0, 6).every((x) => x.code.startsWith("P1-03"))).toBe(true);
    expect(r.slice(6).every((x) => x.code.startsWith("P1-04"))).toBe(true);
  });
  it("섞기 · 붙여 두기: 같은 문제 묶음은 나란히", () => {
    const book = [T("P1-03-B", null, "o1", "o1"), T("P1-03-B", 0, "t1", "o1"), T("P1-04-A", null, "o2", "o2"), T("P1-04-A", 0, "t2", "o2")];
    const r = ids(arrange(book, { order: "mixall", lay: "near", seed: 2 }, (p) => p.of ?? p.code));
    expect(Math.abs(r.indexOf("o1") - r.indexOf("t1"))).toBe(1);
    expect(Math.abs(r.indexOf("o2") - r.indexOf("t2"))).toBe(1);
  });
});
