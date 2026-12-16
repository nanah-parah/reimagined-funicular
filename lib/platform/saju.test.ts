import { describe, expect, it } from "vitest";
import { computeSaju, dayPillar, parseBirth6, pillarText, readSaju, tenGod } from "./saju";

const four = (s: ReturnType<typeof computeSaju>) => [s.hour && pillarText(s.hour), pillarText(s.day), pillarText(s.month), pillarText(s.year)];

describe("사주 계산", () => {
  it("일주: 2000-01-01 은 戊午", () => {
    expect(pillarText(dayPillar(2000, 1, 1))).toBe("戊午");
    expect(pillarText(dayPillar(2024, 2, 4))).toBe("戊戌");
  });
  it("입춘 시각으로 해와 달이 바뀐다(2024 입춘 17:27 KST)", () => {
    expect(four(computeSaju({ y: 2024, m: 2, d: 4 }, { h: 17, mi: 0 })).slice(2)).toEqual(["乙丑", "癸卯"]);
    expect(four(computeSaju({ y: 2024, m: 2, d: 4 }, { h: 17, mi: 40 })).slice(2)).toEqual(["丙寅", "甲辰"]);
  });
  it("시각을 모르면 시주 없이, 절입일이면 알린다", () => {
    const s = computeSaju({ y: 2024, m: 2, d: 4 }, null);
    expect(s.hour).toBeNull();
    expect(s.notes[0]).toContain("입춘");
    expect(computeSaju({ y: 2010, m: 3, d: 15 }, null).notes).toEqual([]);
  });
  it("1995-07-20 10:00 은 乙巳 壬子 癸未 乙亥(lunar-javascript 팔자와 같음)", () => {
    expect(four(computeSaju({ y: 1995, m: 7, d: 20 }, { h: 10, mi: 0 }))).toEqual(["乙巳", "壬子", "癸未", "乙亥"]);
  });
  it("자시는 23:30부터 다음 날, 시 경계는 30분 늦게", () => {
    const a = computeSaju({ y: 2010, m: 3, d: 15 }, { h: 23, mi: 40 });
    expect(pillarText(a.day)).toBe(pillarText(dayPillar(2010, 3, 16)));
    expect(a.hour?.branch).toBe(0);
    expect(computeSaju({ y: 2010, m: 3, d: 15 }, { h: 1, mi: 29 }).hour?.branch).toBe(0);
    expect(computeSaju({ y: 2010, m: 3, d: 15 }, { h: 1, mi: 30 }).hour?.branch).toBe(1);
  });
  it("십성과 힘", () => {
    expect(tenGod(7, 6).name).toBe("겁재");
    expect(tenGod(7, 8).name).toBe("상관");
    const r = readSaju(computeSaju({ y: 1995, m: 7, d: 20 }, { h: 10, mi: 0 }));
    expect(r.elCount).toEqual([2, 1, 1, 0, 4]);
    expect(r.strength.label).toBe("중간");
  });
  it("여섯 자리 생일", () => {
    expect(parseBirth6("100315", new Date("2026-12-16"))).toEqual({ y: 2010, m: 3, d: 15 });
    expect(parseBirth6("950720", new Date("2026-12-16"))).toEqual({ y: 1995, m: 7, d: 20 });
    expect(parseBirth6("100231")).toBeNull();
  });
});
