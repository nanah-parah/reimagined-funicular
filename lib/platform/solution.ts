import { mathText } from "./mathText";

// 해설 글 → HTML. 빈 줄은 새 문단, 줄바꿈은 그대로, **굵은 낱말**은 머리처럼 굵게('## 제목' 줄도 받는다).
// 학생용·선생님용 두 벌이 같은 형식(쌍둥이 은행 시드와 같은 형식). 수식은 mathText 가 KaTeX 로.

export type Audience = "student" | "teacher";
export const AUDIENCE_LABEL: Record<Audience, string> = { student: "학생용", teacher: "선생님용" };

// mathText 가 이스케이프한 뒤의 **…** 를 굵게. 수식 안(KaTeX HTML)에는 ** 가 나오지 않는다.
const bold = (html: string) => html.replace(/\*\*([^*]+?)\*\*/g, '<b class="sol-b">$1</b>');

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
        return `<h4 class="sol-h">${bold(mathText(h[1]))}</h4>${rest ? `<p>${bold(mathText(rest))}</p>` : ""}`;
      }
      return `<p>${bold(mathText(b))}</p>`;
    })
    .join("");
}
