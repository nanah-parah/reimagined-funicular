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
  it("그림 줄은 그 자리에 그림으로, 앞뒤 글은 따로 문단", () => {
    const h = solutionHtml("**ㄴ. 겉넓이**\n![윗면 세 층 a^2-b^2](/sol-figs/elicit/0128-2.svg)\n옆면은 $4a^2$");
    expect(h).toBe(
      '<p><b class="sol-b">ㄴ. 겉넓이</b></p><figure class="sol-fig"><img src="/sol-figs/elicit/0128-2.svg" alt="윗면 세 층 a^2-b^2" loading="lazy" decoding="async"></figure>' +
        h.slice(h.indexOf("</figure>") + 9)
    );
    expect(h.endsWith("</p>")).toBe(true);
    expect(h).toContain('class="katex"');
  });
  it("우리 그림 폴더가 아닌 주소·글 중간의 그림 꼴은 그냥 글", () => {
    expect(solutionHtml("![x](https://evil.example/a.svg)")).not.toContain("<img");
    expect(solutionHtml('![x](/sol-figs/a.svg" onerror="x)')).not.toContain("<img");
    expect(solutionHtml("앞 ![x](/sol-figs/a.svg)")).not.toContain("<img");
  });
});

