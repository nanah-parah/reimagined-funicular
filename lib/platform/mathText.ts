import katex from "katex";

// "다항식 $P(x)=x^3-2x^2+ax+3$을 …" → HTML. 글은 이스케이프, $…$ 는 KaTeX 로 조판한다.
// 문항 본문·선택지·해설에 같이 쓴다. 서버에서 그려 보내므로 학생 기기에는 결과 HTML 만 간다.

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function texToHtml(tex: string, display = false): string {
  return katex.renderToString(tex, { throwOnError: false, displayMode: display, output: "html", strict: "ignore" });
}

export function mathText(src: string): string {
  const out: string[] = [];
  // $$…$$ 를 먼저, 그다음 $…$. \$ 는 글자 그대로.
  const re = /\$\$([\s\S]+?)\$\$|\$((?:\\\$|[^$])+?)\$/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    out.push(esc(src.slice(last, m.index)).replace(/\\\$/g, "$").replace(/\n/g, "<br>"));
    last = m.index! + m[0].length;
    if (m[1] !== undefined) {
      out.push(texToHtml(m[1], true));
      continue;
    }
    // 수식 바로 뒤의 조사·문장부호(",", "로", "의 값")는 수식과 한 덩어리 — 줄 첫머리에 쉼표가 오지 않게
    const tail = /^[^\s$\\]+/.exec(src.slice(last))?.[0] ?? "";
    last += tail.length;
    out.push(`<span class="mt-glue">${texToHtml(m[2])}${esc(tail)}</span>`);
  }
  out.push(esc(src.slice(last)).replace(/\\\$/g, "$").replace(/\n/g, "<br>"));
  return out.join("");
}

// 선택지: 줄마다 하나. 앞의 ①·1. 같은 번호는 떼어 낸다(번호는 조판이 붙인다).
export function splitChoices(raw: string): string[] {
  return raw
    .split(/\n/)
    .map((c) => c.trim().replace(/^([①②③④⑤]|\(?[1-5][).]\s)\s*/, ""))
    .filter(Boolean)
    .slice(0, 5);
}
