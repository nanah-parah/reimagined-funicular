// 서버 채점 — 정답은 이 함수에만 들어오고 학생 기기로는 나가지 않는다.
// 판정은 셋: correct(맞음) · wrong(틀림) · pending(선생님이 볼 것).
// 값으로 확정할 수 있는 답(객관식·수·소수·분수)은 맞음/틀림을 바로 낸다.
// 범위는 구간으로 읽어 값으로 비교한다.
// 식·근호·여러 답은 같은 꼴이면 맞음, 꼴이 다르면 틀렸다고 단정하지 않고 선생님에게 넘긴다.
// 문장 답은 글자까지 같으면 맞음, 아니면 선생님이 본다.

export type Verdict = "correct" | "wrong" | "pending";

export const ANSWER_KINDS = ["객관식", "수", "소수", "분수", "근호", "범위", "식", "여러 답", "문장"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

import { parseRange, rangeEqual } from "./range";

const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩";

// 공통 정리: 앞의 ' 제거, 유니코드 빼기·곱하기, 위첨자, 공백.
export function tidy(raw: string): string {
  let s = raw.trim().replace(/^'/, "");
  s = s.replace(/[−–—]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => "^" + "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c));
  s = s.replace(/\^(\d)\^(\d)/g, "^$1$2"); // x¹² → x^12
  s = s.replace(/sqrt\(([^()]*)\)/gi, "√($1)");
  s = s.replace(/\s+/g, "");
  return s.toLowerCase();
}

function choices(raw: string): string[] {
  const out: string[] = [];
  for (const ch of tidy(raw)) {
    const i = CIRCLED.indexOf(ch);
    if (i >= 0) out.push(String(i + 1));
    else if (/\d/.test(ch)) out.push(ch);
  }
  return [...new Set(out)].sort();
}

// "3", "-2.829", "4/3", "-(2/3)" 를 수로. 못 읽으면 null.
export function toNumber(raw: string): number | null {
  let s = tidy(raw).replace(/,/g, "");
  if (/^-?\(.*\)$/.test(s)) s = s.replace(/^(-?)\((.*)\)$/, "$1$2");
  const frac = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return null;
}

// 맨 바깥의 덧셈·뺄셈으로 항을 나누고, 각 항의 곱 인수를 정렬해 순서를 지운다.
// "4+2√2" 와 "2√2+4", "(x-1)(x+1)" 과 "(x+1)(x-1)" 을 같은 꼴로 본다.
export function canonicalForm(raw: string): string {
  const s = tidy(raw).replace(/^\+/, "");
  const terms: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(") depth++;
    if (c === ")") depth--;
    const prev = s[i - 1];
    if (depth === 0 && (c === "+" || c === "-") && i > 0 && prev !== "^" && prev !== "(" && prev !== "*" && prev !== "/") {
      terms.push(cur);
      cur = c === "-" ? "-" : "";
      continue;
    }
    cur += c;
  }
  terms.push(cur);
  return terms
    .filter((t) => t !== "")
    .map((t) => {
      const neg = t.startsWith("-");
      const body = neg ? t.slice(1) : t;
      // 괄호 인수 나누기: (a)(b)c → [(a),(b),c]
      const factors: string[] = [];
      let d = 0;
      let f = "";
      for (const ch of body) {
        if (ch === "(" && d === 0 && f && !f.endsWith("√") && !f.endsWith("^")) {
          factors.push(f);
          f = "";
        }
        if (ch === "(") d++;
        if (ch === ")") d--;
        f += ch;
        if (ch === ")" && d === 0) {
          factors.push(f);
          f = "";
        }
      }
      if (f) factors.push(f);
      return (neg ? "-" : "+") + factors.map((x) => x.replace(/^\*|\*$/g, "")).filter(Boolean).sort().join("*");
    })
    .sort()
    .join("");
}

// 여러 답: 쉼표로 나눈 조각을 각각 정리해 순서 없이 비교. "몫: 2x²-3x+6, 나머지: -5"
function parts(raw: string): string[] {
  return tidy(raw)
    .split(/[,，]/)
    .map((p) => p.replace(/^[^:=]*[:=]/, (m) => (/[a-z]/.test(m) && m.length <= 3 ? m : "")))
    .map(canonicalForm)
    .sort();
}

export function grade(kind: string, answer: string, submitted: string): Verdict {
  if (!submitted.trim()) return "wrong";
  switch (kind) {
    case "객관식": {
      const a = choices(answer);
      return a.length > 0 && a.join() === choices(submitted).join() ? "correct" : "wrong";
    }
    case "수":
    case "소수":
    case "분수": {
      const a = toNumber(answer);
      const b = toNumber(submitted);
      if (a === null) return "pending";
      if (b === null) return "wrong";
      return Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a)) ? "correct" : "wrong";
    }
    case "범위": {
      // 구간으로 읽히면 값으로 확정한다. 읽히지 않는 꼴만 선생님에게.
      const a = parseRange(answer);
      const b = parseRange(submitted);
      if (a && b) return rangeEqual(a, b) ? "correct" : "wrong";
      if (tidy(answer) === tidy(submitted)) return "correct";
      return "pending";
    }
    case "근호":
    case "식": {
      if (tidy(answer) === tidy(submitted)) return "correct";
      if (canonicalForm(answer) === canonicalForm(submitted)) return "correct";
      const a = toNumber(answer);
      const b = toNumber(submitted);
      if (a !== null && b !== null) return Math.abs(a - b) < 1e-9 ? "correct" : "wrong";
      return "pending";
    }
    case "여러 답":
      return parts(answer).join("|") === parts(submitted).join("|") ? "correct" : "pending";
    default:
      return tidy(answer) === tidy(submitted) ? "correct" : "pending";
  }
}
