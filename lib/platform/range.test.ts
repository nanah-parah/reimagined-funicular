import { describe, expect, it } from "vitest";
import { evalEnd, parseRange, rangeHint } from "./range";
import { grade } from "./grading";

describe("끝값 계산", () => {
  it("수·분수·근호", () => {
    expect(evalEnd("-1")).toBe(-1);
    expect(evalEnd("4/2")).toBe(2);
    expect(evalEnd("1+√2")).toBeCloseTo(1 + Math.SQRT2);
    expect(evalEnd("2√3")).toBeCloseTo(2 * Math.sqrt(3));
    expect(evalEnd("−(3/2)")).toBe(-1.5);
    expect(evalEnd("√(-1)")).toBeNull();
    expect(evalEnd("a")).toBeNull();
  });
});

describe("범위 읽기", () => {
  it("쓰는 방향이 달라도 같은 구간", () => {
    expect(grade("범위", "-1<x<=2", "−1 < x ≤ 2")).toBe("correct");
    expect(grade("범위", "-1<x<=2", "2>=x>-1")).toBe("correct");
    expect(grade("범위", "x>3", "3<x")).toBe("correct");
    expect(grade("범위", "-1<x<=2", "-2/2<x<=4/2")).toBe("correct");
  });
  it("두 조각과 ≠", () => {
    expect(grade("범위", "x<-1 또는 x>3", "x>3, x<-1")).toBe("correct");
    expect(grade("범위", "x≠2", "x<2 또는 x>2")).toBe("correct");
    expect(grade("범위", "x<-1 또는 x>3", "x<=-1 또는 x>3")).toBe("wrong");
  });
  it("모든 실수·해 없음·한 점", () => {
    expect(grade("범위", "모든 실수", "실수 전체")).toBe("correct");
    expect(grade("범위", "해는 없다", "해 없음")).toBe("correct");
    expect(grade("범위", "x=2", "x = 4/2")).toBe("correct");
    expect(parseRange("3<x<1")).toEqual([]);
  });
  it("틀림과 넘김", () => {
    expect(grade("범위", "-1<x<=2", "-1<x<2")).toBe("wrong");
    expect(grade("범위", "-1<x<=2", "x는 -1보다 크다")).toBe("pending");
  });
  it("끝값만 다르면 귀띔", () => {
    expect(rangeHint("-1<x<=2", "-1<=x<=2")).toBe("boundary");
    expect(rangeHint("-1<x<=2", "-1<x<3")).toBeNull();
    expect(rangeHint("-1<x<=2", "-1<x<=2")).toBeNull();
  });
});

describe("x 말고 다른 글자", () => {
  it("k, a 범위", () => {
    expect(grade("범위", "-1/4≤k<2", "-0.25<=k<2")).toBe("correct");
    expect(grade("범위", "-1/4≤k<2", "2>k>=-1/4")).toBe("correct");
    expect(grade("범위", "a≤1/3", "a<=2/6")).toBe("correct");
    expect(grade("범위", "a≥2", "2≤a")).toBe("correct");
    expect(grade("범위", "a≥2", "a>2")).toBe("wrong");
    expect(rangeHint("a≥2", "a>2")).toBe("boundary");
    expect(grade("범위", "a≤1/3 또는 a≥2", "a>=2, a<=1/3")).toBe("correct");
  });
});
