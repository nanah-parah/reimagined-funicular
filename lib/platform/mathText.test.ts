import { describe, expect, it } from "vitest";
import { bodyHtml, mathText, splitBody, splitChoices } from "./mathText";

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

describe("splitBody / bodyHtml", () => {
  it("그림 줄을 글과 나눈다", () => {
    const { text, figs } = splitBody("그래프가 그림과 같을 때\n![y=f(x) 그래프](/sol-figs/twin-c1/c1-02-a-1.svg)");
    expect(text).toBe("그래프가 그림과 같을 때");
    expect(figs).toEqual([{ alt: "y=f(x) 그래프", src: "/sol-figs/twin-c1/c1-02-a-1.svg" }]);
  });
  it("우리 그림 폴더 밖 주소는 글로 둔다", () => {
    const { figs } = splitBody("![x](https://evil.example/a.svg)");
    expect(figs).toHaveLength(0);
  });
  it("그림 없으면 본문 그대로", () => {
    expect(bodyHtml("$x$")).toBe(mathText("$x$"));
    expect(bodyHtml("글\n![g](/sol-figs/a.svg)")).toContain('<figure class="q-fig"><img src="/sol-figs/a.svg"');
  });
});
