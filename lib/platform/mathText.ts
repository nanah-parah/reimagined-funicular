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

// 그림 줄: ![설명](/sol-figs/…/이름.svg) 이 한 줄을 다 차지할 때만. 주소는 우리 public/sol-figs 아래로만 받는다.
// 해설(solution.ts)과 문제 본문이 같은 규칙을 쓴다. 설명은 alt 글(화면 읽기·그림이 안 열릴 때)로만 쓴다.
export const FIG = /^!\[([^\]\n]*)\]\((\/sol-figs\/[A-Za-z0-9_\-/]+\.svg)\)$/;
export const figHtml = (alt: string, src: string, cls = "sol-fig") =>
  `<figure class="${cls}"><img src="${src}" alt="${esc(alt)}" loading="lazy" decoding="async"></figure>`;

// 문제 본문: 그림 줄을 떼어 글(text)과 그림(figs)으로 나눈다. 그림은 글 아래, 선택지 위에 놓는다
// (쌍둥이 은행 그래프 문항, 12-16). 그림 줄이 없으면 text 가 본문 그대로다.
export function splitBody(src: string): { text: string; figs: { alt: string; src: string }[] } {
  const figs: { alt: string; src: string }[] = [];
  const keep: string[] = [];
  for (const line of src.split("\n")) {
    const f = FIG.exec(line.trim());
    if (f) figs.push({ alt: f[1], src: f[2] });
    else keep.push(line);
  }
  return { text: figs.length ? keep.join("\n").trim() : src, figs };
}

export const bodyFigsHtml = (figs: { alt: string; src: string }[]) =>
  figs.map((f) => figHtml(f.alt, f.src, "q-fig")).join("");

// 본문 한 덩어리(글 + 그림)를 HTML 로. 블록 요소(div)에 넣을 때 쓴다.
export function bodyHtml(src: string): string {
  const { text, figs } = splitBody(src);
  return (text ? mathText(text) : "") + bodyFigsHtml(figs);
}

// 선택지: 줄마다 하나. 앞의 ①·1. 같은 번호는 떼어 낸다(번호는 조판이 붙인다).
export function splitChoices(raw: string): string[] {
  return raw
    .split(/\n/)
    .map((c) => c.trim().replace(/^([①②③④⑤]|\(?[1-5][).]\s)\s*/, ""))
    .filter(Boolean)
    .slice(0, 5);
}
