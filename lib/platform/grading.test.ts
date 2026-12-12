import { describe, expect, it } from "vitest";
import { canonicalForm, grade, toNumber } from "./grading";

describe("객관식", () => {
  it("동그라미 번호와 숫자 모두", () => {
    expect(grade("객관식", "②", "2")).toBe("correct");
    expect(grade("객관식", "②", "②")).toBe("correct");
    expect(grade("객관식", "②", "3")).toBe("wrong");
    expect(grade("객관식", "②", "")).toBe("wrong");
  });
});

describe("수", () => {
  it("시트의 ' 표기와 유니코드 빼기", () => {
    expect(grade("수", "'-2", "-2")).toBe("correct");
    expect(grade("수", "'-2", "−2")).toBe("correct");
    expect(grade("수", "'94", "94")).toBe("correct");
    expect(grade("수", "'94", "49")).toBe("wrong");
    expect(grade("소수", "'-2.829", "-2.829")).toBe("correct");
    expect(grade("수", "'3", "x")).toBe("wrong");
  });
  it("분수", () => {
    expect(toNumber("4/3")).toBeCloseTo(1.3333333);
    expect(grade("분수", "4/3", "8/6")).toBe("correct");
  });
});

describe("식·근호", () => {
  it("항 순서와 인수 순서는 보지 않는다", () => {
    expect(grade("근호", "4+2√2", "2√2+4")).toBe("correct");
    expect(grade("식", "(x-1)(x+1)(x+2)(x+3)", "(x+3)(x+2)(x+1)(x-1)")).toBe("correct");
    expect(grade("식", "3x²-9x+6", "3x^2-9x+6")).toBe("correct");
    expect(grade("식", "3x²-9x+6", "-9x+3x^2+6")).toBe("correct");
    expect(grade("식", "6x²y²+3xy³-3y⁴", "3xy^3+6x^2y^2-3y^4")).toBe("correct");
  });
  it("꼴이 달라도 값으로 판정", () => {
    expect(grade("식", "(x-1)(x+1)", "(1+x)(x-1)")).toBe("correct");
    expect(grade("식", "3x²-9x+6", "6-9x+3x^2")).toBe("correct");
    expect(grade("근호", "4+2√2", "4+3√2")).toBe("wrong");
    expect(grade("근호", "9√3/2", "4.5√3")).toBe("correct");
  });
  it("음수 지수·괄호 안 부호는 항을 나누지 않는다", () => {
    expect(canonicalForm("(x-1)(x²+4x+8)")).toBe(canonicalForm("(x²+4x+8)(x-1)"));
  });
});

describe("여러 답·문장", () => {
  it("순서 없이", () => {
    expect(grade("여러 답", "몫: 2x²-3x+6, 나머지: -5", "나머지: -5, 몫: 2x^2-3x+6")).toBe("correct");
    expect(grade("여러 답", "나머지: 7, a=-3", "a=-3, 나머지: 7")).toBe("correct");
  });
  it("문장은 낱말로", () => {
    expect(grade("문장", "빗변의 길이가 c인 직각삼각형", "빗변의 길이가 c인 직각삼각형")).toBe("correct");
    expect(grade("문장", "빗변의 길이가 c인 직각삼각형", "빗변의 길이가 c인 직각 삼각형")).toBe("correct");
    expect(grade("문장", "빗변의 길이가 c인 직각삼각형", "정삼각형")).toBe("wrong");
    expect(grade("문장", "서로 다른 두 실근", "서로 다른 두 허근")).toBe("wrong");
  });
  it("정답이 없을 때만 대기", () => {
    expect(grade("식", "", "x")).toBe("pending");
  });
});
