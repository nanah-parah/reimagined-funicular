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
  it("parah lemma 문단은 따로 블록, 칸 이름은 dt, 이어지는 줄은 앞 칸에", () => {
    const h = solutionHtml(
      "풀이\n\n**parah lemma · 합이 0인 세 수**\n명제 · $a+b+c=0$이면\n따라서 $a^3+b^3+c^3=3abc$\n성립 조건 · 합이 $0$일 때만\n유도 · 첫 인수가 $0$\n\n**답** $3$"
    );
    expect(h).toContain('<aside class="sol-lemma"><div class="sol-lemma-h"><span>parah lemma</span><b>합이 0인 세 수</b></div><dl>');
    expect(h.match(/<dt>/g)?.length).toBe(3);
    expect(h).toContain('<div data-k="명제"><dt>명제</dt><dd>');
    expect(h.slice(h.indexOf("<dt>명제"), h.indexOf("<dt>성립")).match(/<br>/g)?.length).toBe(1);
    expect(h.startsWith("<p>풀이</p><aside")).toBe(true);
    expect(h.endsWith("</p>")).toBe(true);
  });
  it("글 속 (parah lemma · …) 참조는 그냥 글", () => {
    expect(solutionHtml("(parah lemma · 세 제곱)에서 바로")).not.toContain("sol-lemma");
  });
  it("lemma 머리 바로 아래 그림 줄은 블록 안 그림으로", () => {
    const h = solutionHtml("**parah lemma · 근의 간격**\n![두 근 사이 거리](/sol-figs/lemma/root-gap.svg)\n명제 · 간격은 $\\sqrt{D}/|a|$");
    expect(h).toContain('</div><figure class="sol-fig"><img src="/sol-figs/lemma/root-gap.svg"');
    expect(h).toContain("<dt>명제</dt>");
    expect(h).not.toContain("sol-lemma-lead");
  });
});
