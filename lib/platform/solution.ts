import { mathText } from "./mathText";

// 해설 글 → HTML. 빈 줄은 새 문단, 줄바꿈은 그대로, **굵은 낱말**은 머리처럼 굵게('## 제목' 줄도 받는다).
// 학생용·선생님용 두 벌이 같은 형식(쌍둥이 은행 시드와 같은 형식). 수식은 mathText 가 KaTeX 로.

export type Audience = "student" | "teacher";
export const AUDIENCE_LABEL: Record<Audience, string> = { student: "학생용", teacher: "선생님용" };

// mathText 가 이스케이프한 뒤의 **…** 를 굵게. 수식 안(KaTeX HTML)에는 ** 가 나오지 않는다.
const bold = (html: string) => html.replace(/\*\*([^*]+?)\*\*/g, '<b class="sol-b">$1</b>');

// 그림 줄: ![설명](/sol-figs/…/이름.svg) 이 한 줄을 다 차지할 때만. 주소는 우리 public/sol-figs 아래로만 받는다.
// 설명은 alt 글(화면 읽기·그림이 안 열릴 때)로만 쓴다.
const FIG = /^!\[([^\]\n]*)\]\((\/sol-figs\/[A-Za-z0-9_\-/]+\.svg)\)$/;
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const figHtml = (alt: string, src: string) =>
  `<figure class="sol-fig"><img src="${src}" alt="${escAttr(alt)}" loading="lazy" decoding="async"></figure>`;

// 문단 안에서 그림 줄을 떼어 그 자리에 그림을, 나머지 줄은 앞뒤로 문단을 만든다.
function paragraph(text: string): string {
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    const t = buf.join("\n").trim();
    if (t) out.push(`<p>${bold(mathText(t))}</p>`);
    buf = [];
  };
  for (const line of text.split("\n")) {
    const f = FIG.exec(line.trim());
    if (f) {
      flush();
      out.push(figHtml(f[1], f[2]));
    } else buf.push(line);
  }
  flush();
  return out.join("");
}

// parah lemma 블록(원장 12-12): 첫 줄이 **parah lemma · 제목** 인 문단 하나를 따로 묶는다. 선 없이 옅은 바탕색으로만 구분.
// 안의 줄은 명제·성립 조건·적용·교과 근거·유도 같은 칸 이름 + ' · ' 로 시작한다. 칸 이름 없는 줄은 앞 칸에 잇는다.
// 해설 시드 다섯 종(ELICIT·OPUS·RADIX·쌍둥이·시중교재)이 모두 이 꼴로 쓴다. 글 속 (parah lemma · …) 참조는 그대로 글.
const LEMMA_HEAD = /^\*\*parah lemma\s*·\s*(.+?)\*\*\s*(.*)$/;
const LEMMA_KEY = /^(명제|성립 조건|적용|교과 근거|유도|증명|주의|반례|예)\s*·\s*(.*)$/;
const inline = (t: string) => bold(mathText(t));

function lemmaHtml(block: string): string | null {
  const lines = block.split("\n");
  const h = LEMMA_HEAD.exec(lines[0].trim());
  if (!h) return null;
  const rows: { key: string; text: string[] }[] = [];
  const lead: string[] = h[2] ? [h[2]] : [];
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    const k = LEMMA_KEY.exec(line);
    if (k) rows.push({ key: k[1], text: [k[2]] });
    else if (rows.length) rows[rows.length - 1].text.push(line);
    else lead.push(line);
  }
  const cell = (t: string[]) => {
    const f = t.length === 1 ? FIG.exec(t[0]) : null;
    return f ? figHtml(f[1], f[2]) : paragraph(t.join("\n")).replace(/^<p>([\s\S]*)<\/p>$/, "$1");
  };
  return (
    `<aside class="sol-lemma"><div class="sol-lemma-h"><span>parah lemma</span><b>${inline(h[1])}</b></div>` +
    // 명제 앞 줄: 그림 줄(lemma 그림, /sol-figs/lemma/…)이면 그림으로, 글이면 머리글 문단으로.
    (lead.length ? paragraph(lead.join("\n")).replace(/<p>/g, '<p class="sol-lemma-lead">') : "") +
    (rows.length
      ? `<dl>${rows.map((r) => `<div data-k="${escAttr(r.key)}"><dt>${r.key}</dt><dd>${cell(r.text)}</dd></div>`).join("")}</dl>`
      : "") +
    `</aside>`
  );
}

export function solutionHtml(src: string): string {
  return src
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const b = block.trim();
      const lemma = lemmaHtml(b);
      if (lemma) return lemma;
      const h = /^##\s+(.+)$/.exec(b.split("\n")[0]);
      if (h) {
        const rest = b.split("\n").slice(1).join("\n").trim();
        return `<h4 class="sol-h">${bold(mathText(h[1]))}</h4>${rest ? paragraph(rest) : ""}`;
      }
      return paragraph(b);
    })
    .join("");
}
