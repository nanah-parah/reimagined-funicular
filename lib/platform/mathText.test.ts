import { describe, expect, it } from "vitest";
import { mathText, splitChoices } from "./mathText";

describe("mathText", () => {
  it("글은 이스케이프, 수식은 KaTeX", () => {
    const h = mathText("다항식 $x^2$을 <b> 나눈");
    expect(h).toContain("&lt;b&gt;");
    expect(h).toContain('class="katex"');
    expect(h.startsWith("다항식 ")).toBe(true);
  });
  it("잘못된 수식도 멈추지 않는다", () => {
    expect(() => mathText("$\\frac{1$")).not.toThrow();
  });
  it("\\$ 는 글자 그대로", () => {
    expect(mathText("가격 \\$5")).toBe("가격 $5");
  });
});

describe("splitChoices", () => {
  it("줄마다, 번호 떼기", () => {
    expect(splitChoices("① $-1$\n② $0$\n③ 1\n④ 2\n⑤ 3")).toEqual(["$-1$", "$0$", "1", "2", "3"]);
    expect(splitChoices("-8\n-6\n-4\n-2\n0")).toEqual(["-8", "-6", "-4", "-2", "0"]);
  });
});

describe("mathText glue", () => {
  it("수식 뒤 쉼표·조사는 수식과 한 덩어리", () => {
    const h = mathText("$x+1$, $x-2$로 모두");
    expect(h).toMatch(/<span class="mt-glue">[\s\S]*<\/span>,<\/span>/);
    expect(h).toContain("로</span> 모두");
  });
});
