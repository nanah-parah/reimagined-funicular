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

export function solutionHtml(src: string): string {
  return src
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const b = block.trim();
      const h = /^##\s+(.+)$/.exec(b.split("\n")[0]);
      if (h) {
        const rest = b.split("\n").slice(1).join("\n").trim();
        return `<h4 class="sol-h">${bold(mathText(h[1]))}</h4>${rest ? paragraph(rest) : ""}`;
      }
      return paragraph(b);
    })
    .join("");
}
