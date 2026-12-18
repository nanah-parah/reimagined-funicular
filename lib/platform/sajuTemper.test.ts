import { describe, expect, it } from "vitest";
import { computeSaju, readSaju } from "./saju";
import { callName, composeTemper, seasonOf } from "./sajuTemper";

// 원장님 원국 대신 아무 날짜(공개 저장소라 원장님 생년월일은 넣지 않는다)
const someone = readSaju(computeSaju({ y: 1990, m: 1, d: 1 }, { h: 9, mi: 0 }));
const flat = (name: string, b: { y: number; m: number; d: number }) => {
  const t = composeTemper(name, readSaju(computeSaju(b, { h: 14, mi: 20 })), someone);
  return [...t.summary, ...[...t.tensions, ...t.day, t.strength, ...t.elements, ...(t.withDirector ?? [])].flatMap((x) => [...x.text, x.teach ?? ""])].filter(Boolean);
};

describe("성향 글 엮기", () => {
  it("부르는 이름", () => {
    expect(callName("김하윤")).toBe("하윤이");
    expect(callName("한지우")).toBe("지우");
    expect(callName("남궁")).toBe("남궁이");
  });
  it("철", () => {
    expect([2, 5, 8, 11].map(seasonOf)).toEqual([0, 1, 2, 3]);
  });
  it("일간이 같아도 철·일지·힘이 다르면 다른 글", () => {
    const a = flat("김하윤", { y: 2010, m: 3, d: 15 }); // 갑목, 봄
    const b = flat("정서윤", { y: 2010, m: 6, d: 3 }); // 갑목, 여름
    const shared = b.filter((x) => a.includes(x)).length;
    expect(shared / b.length).toBeLessThan(0.5);
  });
  it("한 장 안에서 같은 문장이 되풀이되지 않고, 줄표를 쓰지 않는다", () => {
    for (let m = 1; m <= 12; m++) {
      const s = flat("김하윤", { y: 2009, m, d: 9 });
      expect(new Set(s).size).toBe(s.length);
      expect(s.join(" ")).not.toMatch(/[—–]/);
    }
  });
});
