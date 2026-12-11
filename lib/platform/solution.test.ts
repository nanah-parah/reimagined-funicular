import { describe, expect, it } from "vitest";
import { solutionHtml } from "./solution";

describe("해설 글", () => {
  it("빈 줄로 문단, ## 로 작은 머리, 수식은 KaTeX", () => {
    const h = solutionHtml("## 풀이 ①\n나머지정리에 의해 $P(1)=4$\n\n따라서 $a=2$ 입니다.");
    expect(h.startsWith('<h4 class="sol-h">풀이 ①</h4><p>')).toBe(true);
    expect(h.match(/<p>/g)?.length).toBe(2);
    expect(h).toContain('class="katex"');
  });
  it("**굵은 낱말** 머리", () => {
    expect(solutionHtml("**착안** 나머지정리")).toBe('<p><b class="sol-b">착안</b> 나머지정리</p>');
  });
  it("글은 이스케이프한다", () => {
    expect(solutionHtml("<b>x</b>")).toBe("<p>&lt;b&gt;x&lt;/b&gt;</p>");
  });
});
