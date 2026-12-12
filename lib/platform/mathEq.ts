// 수식이 같은지 값으로 가린다. 정답과 학생 답을 같은 식으로 읽어, 문자에 여러 값을 넣어 보고 비교한다.
// 꼴이 달라도(전개·인수분해·항 순서·약분·√ 정리·복소수) 값이 같으면 같은 답이다.
// 서버 채점 전용 — 정답은 이 파일 밖 학생 기기로 나가지 않는다.

type C = { re: number; im: number };
const cx = (re: number, im = 0): C => ({ re, im });
const add = (a: C, b: C) => cx(a.re + b.re, a.im + b.im);
const sub = (a: C, b: C) => cx(a.re - b.re, a.im - b.im);
const mul = (a: C, b: C) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a: C, b: C) => {
  const d = b.re * b.re + b.im * b.im;
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};
const mod = (a: C) => Math.hypot(a.re, a.im);
function csqrt(a: C): C {
  const r = mod(a);
  const re = Math.sqrt(Math.max(0, (r + a.re) / 2));
  const im = Math.sqrt(Math.max(0, (r - a.re) / 2));
  return cx(re, a.im < 0 ? -im : im);
}
function cpow(a: C, b: C): C {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let n = Math.abs(b.re);
    let out = cx(1);
    let base = a;
    while (n > 0) {
      if (n & 1) out = mul(out, base);
      base = mul(base, base);
      n >>= 1;
    }
    return b.re < 0 ? div(cx(1), out) : out;
  }
  if (mod(a) === 0) return cx(0);
  const lr = Math.log(mod(a));
  const th = Math.atan2(a.im, a.re);
  const er = Math.exp(b.re * lr - b.im * th);
  const t = b.im * lr + b.re * th;
  return cx(er * Math.cos(t), er * Math.sin(t));
}
function fact(a: C): C {
  if (a.im !== 0 || !Number.isInteger(a.re) || a.re < 0 || a.re > 30) return cx(NaN);
  let p = 1;
  for (let k = 2; k <= a.re; k++) p *= k;
  return cx(p);
}

type Node =
  | { t: "n"; v: C }
  | { t: "v"; name: string }
  | { t: "u"; op: "-" | "√" | "!" | "|"; a: Node }
  | { t: "b"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node };

// ── 정리 ──────────────────────────────────────────────
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const comb = (n: number, r: number) => {
  if (r < 0 || r > n) return 0;
  let v = 1;
  for (let k = 1; k <= r; k++) v = (v * (n - r + k)) / k;
  return Math.round(v);
};
const perm = (n: number, r: number) => {
  if (r < 0 || r > n) return 0;
  let v = 1;
  for (let k = 0; k < r; k++) v *= n - k;
  return v;
};

// 행렬 (3 -6; 9 0) 의 칸 나누기를 공백 대신 쉼표로 바꿔 둔다 — 공백을 지운 뒤에도 칸이 남도록. 행렬은 ⟦ ⟧ 로 감싼다.
function markMatrices(s: string): string {
  // [[0,1],[1,0]] 꼴도 행렬로
  s = s.replace(/\[\s*\[([^\[\]]*(?:\]\s*,\s*\[[^\[\]]*)*)\]\s*\]/g, (_, body: string) => "(" + body.split(/\]\s*,\s*\[/).join(";") + ")");
  return s.replace(/[(\[]([^()\[\]]*;[^()\[\]]*)[)\]]/g, (_, body: string) => {
    const rows = body.split(";").map((row) => {
      const raw = row.trim().split(/[\s,]+/).filter(Boolean);
      const cells: string[] = [];
      for (const tok of raw) {
        const prev = cells[cells.length - 1];
        if (prev !== undefined && (/^[+\-*/^]$/.test(tok) || /[+\-*/^]$/.test(prev) || /^[*/^]/.test(tok))) cells[cells.length - 1] = prev + tok;
        else cells.push(tok);
      }
      return cells.join(",");
    });
    return "⟦" + rows.join(";") + "⟧";
  });
}

export function norm(raw: string): string {
  let s = (raw ?? "").trim().replace(/^'/, "");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => "^" + [...m].map((c) => SUP.indexOf(c)).join(""));
  s = s.normalize("NFKC");
  s = s.replace(/[−–—‐]/g, "-").replace(/[×∙⋅]/g, "*").replace(/·/g, "*").replace(/÷/g, "/");
  s = s.replace(/<=|=</g, "≤").replace(/>=|=>/g, "≥").replace(/≦/g, "≤").replace(/≧/g, "≥").replace(/!=/g, "≠");
  s = s.replace(/\+-|\+\/-/g, "±").replace(/-\+/g, "∓");
  s = s.replace(/sqrt/gi, "√").replace(/루트/g, "√");
  s = s.replace(/(\d+)\s*([CP])\s*(\d+)/g, (_, n, k, r) => String(k === "C" ? comb(+n, +r) : perm(+n, +r)));
  s = s.replace(/[　]/g, " ");
  s = markMatrices(s);
  s = s.replace(/\s+/g, "");
  s = s.replace(/\{/g, "(").replace(/\}/g, ")");
  return s.toLowerCase();
}

// ── 읽기 ──────────────────────────────────────────────
const GREEK = "αβγδεθλμωφψρστ";
class Parser {
  i = 0;
  constructor(private s: string) {}
  peek() {
    return this.s[this.i];
  }
  eat(c: string) {
    if (this.s[this.i] === c) {
      this.i++;
      return true;
    }
    return false;
  }
  startsPrimary() {
    const c = this.peek();
    return c !== undefined && (/[0-9.a-z(√π[]/.test(c) || GREEK.includes(c));
  }
  expr(): Node {
    let a = this.term();
    for (;;) {
      const c = this.peek();
      if (c === "+" || c === "-") {
        this.i++;
        a = { t: "b", op: c, a, b: this.term() };
      } else return a;
    }
  }
  term(): Node {
    let a = this.unary();
    for (;;) {
      const c = this.peek();
      if (c === "*" || c === "/") {
        this.i++;
        a = { t: "b", op: c, a, b: this.unary() };
      } else if (this.startsPrimary()) a = { t: "b", op: "*", a, b: this.power() };
      else return a;
    }
  }
  unary(): Node {
    if (this.eat("-")) return { t: "u", op: "-", a: this.unary() };
    if (this.eat("+")) return this.unary();
    return this.power();
  }
  power(): Node {
    const a = this.postfix();
    if (this.eat("^")) return { t: "b", op: "^", a, b: this.unary() };
    return a;
  }
  postfix(): Node {
    let a = this.primary();
    while (this.eat("!")) a = { t: "u", op: "!", a };
    return a;
  }
  primary(): Node {
    const c = this.peek();
    if (c === undefined) throw new Error("end");
    if (c === "(" || c === "[") {
      this.i++;
      const a = this.expr();
      if (!this.eat(")") && !this.eat("]")) throw new Error(")");
      return a;
    }
    if (c === "|") {
      this.i++;
      const a = this.expr();
      if (!this.eat("|")) throw new Error("|");
      return { t: "u", op: "|", a };
    }
    if (c === "√") {
      this.i++;
      // √ 바로 뒤의 수·문자·괄호 하나에만 걸린다: √3i = √3·i
      return { t: "u", op: "√", a: this.postfix() };
    }
    const num = this.s.slice(this.i).match(/^(\d+\.?\d*|\.\d+)/);
    if (num) {
      this.i += num[0].length;
      return { t: "n", v: cx(Number(num[0])) };
    }
    if (c === "π") {
      this.i++;
      return { t: "n", v: cx(Math.PI) };
    }
    if (/[a-z]/.test(c) || GREEK.includes(c)) {
      this.i++;
      if (c === "i") return { t: "n", v: cx(0, 1) };
      return { t: "v", name: c };
    }
    throw new Error("char " + c);
  }
}

const parseCache = new Map<string, Node | null>();
export function parseExpr(s: string): Node | null {
  if (parseCache.has(s)) return parseCache.get(s)!;
  let out: Node | null = null;
  try {
    if (s && !/[가-힣⟦]/.test(s)) {
      const p = new Parser(s);
      const n = p.expr();
      if (p.i === s.length) out = n;
    }
  } catch {
    out = null;
  }
  if (parseCache.size > 5000) parseCache.clear();
  parseCache.set(s, out);
  return out;
}

function evalNode(n: Node, env: Record<string, C>): C {
  switch (n.t) {
    case "n":
      return n.v;
    case "v":
      return env[n.name] ?? cx(NaN);
    case "u": {
      const a = evalNode(n.a, env);
      if (n.op === "-") return cx(-a.re, -a.im);
      if (n.op === "√") return csqrt(a);
      if (n.op === "|") return cx(mod(a));
      return fact(a);
    }
    case "b": {
      const a = evalNode(n.a, env);
      const b = evalNode(n.b, env);
      if (n.op === "+") return add(a, b);
      if (n.op === "-") return sub(a, b);
      if (n.op === "*") return mul(a, b);
      if (n.op === "/") return div(a, b);
      return cpow(a, b);
    }
  }
}

function varsOf(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === "v") out.add(n.name);
  else if (n.t === "u") varsOf(n.a, out);
  else if (n.t === "b") {
    varsOf(n.a, out);
    varsOf(n.b, out);
  }
  return out;
}

// ± 를 풀어 식 여러 개로. ∓ 는 반대 부호.
export function expandPm(s: string): string[] {
  const k = s.search(/[±∓]/);
  if (k < 0) return [s];
  const plusFirst = s[k] === "±";
  const rest = s.slice(k + 1);
  const a = expandPm(s.slice(0, k) + (plusFirst ? "+" : "-") + rest.replace(/∓/, plusFirst ? "-" : "+"));
  const b = expandPm(s.slice(0, k) + (plusFirst ? "-" : "+") + rest.replace(/∓/, plusFirst ? "+" : "-"));
  return [...a, ...b];
}

// 시험 점 — 0·1·작은 정수를 피한 값. 같은 점을 매번 써서 판정이 흔들리지 않게.
const POINTS = [
  [1.37, 2.11, 0.73, 1.89, 2.57, 0.61, 1.23, 2.93],
  [2.41, 0.83, 1.67, 1.19, 0.97, 2.29, 1.51, 0.69],
  [0.59, 1.73, 2.37, 0.89, 1.41, 1.07, 2.63, 1.97],
  [1.81, 1.29, 0.91, 2.47, 1.13, 1.61, 0.77, 2.19],
];
const close = (a: C, b: C) => mod(sub(a, b)) <= 1e-7 * Math.max(1, mod(a), mod(b));
const finite = (a: C) => Number.isFinite(a.re) && Number.isFinite(a.im);

function envAt(k: number, names: string[]): Record<string, C> {
  const env: Record<string, C> = {};
  names.forEach((v, j) => (env[v] = cx(POINTS[k][j % 8] + 0.01 * Math.floor(j / 8))));
  return env;
}

// 두 식이 모든 점에서 같은 값인가. 읽을 수 없으면 null.
export function sameFn(a: Node, b: Node): boolean {
  const names = [...new Set([...varsOf(a), ...varsOf(b)])].sort();
  let ok = 0;
  for (let k = 0; k < POINTS.length; k++) {
    const env = envAt(k, names);
    const x = evalNode(a, env);
    const y = evalNode(b, env);
    if (!finite(x) || !finite(y)) continue;
    if (!close(x, y)) return false;
    ok++;
  }
  return ok >= 2;
}

// a = c·b (c 는 0이 아닌 상수)인가. sign>0 이면 c>0 인 실수만.
export function proportional(a: Node, b: Node, positive = false): boolean {
  const names = [...new Set([...varsOf(a), ...varsOf(b)])].sort();
  let ratio: C | null = null;
  let ok = 0;
  for (let k = 0; k < POINTS.length; k++) {
    const env = envAt(k, names);
    const x = evalNode(a, env);
    const y = evalNode(b, env);
    if (!finite(x) || !finite(y)) continue;
    if (mod(y) < 1e-12 || mod(x) < 1e-12) {
      if (mod(y) < 1e-12 && mod(x) < 1e-12) continue;
      return false;
    }
    const r = div(x, y);
    if (ratio === null) ratio = r;
    else if (!close(r, ratio)) return false;
    ok++;
  }
  if (!ratio || ok < 2) return false;
  if (positive) return Math.abs(ratio.im) < 1e-9 && ratio.re > 0;
  return true;
}

// 두 값 목록이 순서 없이 같은가(± 로 풀린 값들).
function sameMultiset(as: Node[], bs: Node[]): boolean {
  if (as.length !== bs.length) return false;
  const used = new Array(bs.length).fill(false);
  for (const a of as) {
    const j = bs.findIndex((b, k) => !used[k] && sameFn(a, b));
    if (j < 0) return false;
    used[j] = true;
  }
  return true;
}

// 식 두 개(± 포함)가 같은가. 읽을 수 없는 쪽이 있으면 null.
export function exprEq(a: string, b: string): boolean | null {
  const as = expandPm(a).map(parseExpr);
  const bs = expandPm(b).map(parseExpr);
  if (as.some((x) => !x) || bs.some((x) => !x)) return null;
  return sameMultiset(as as Node[], bs as Node[]);
}
export const parses = (s: string) => expandPm(s).every((x) => parseExpr(x) !== null);
export function nodeOf(s: string): Node | null {
  return parseExpr(s);
}
export function diffNode(l: string, r: string): Node | null {
  const a = parseExpr(l);
  const b = parseExpr(r);
  return a && b ? { t: "b", op: "-", a, b } : null;
}

// ── 꼴 ────────────────────────────────────────────────
// 인수분해를 물었는데 전개해 쓰거나, 전개를 물었는데 문제 그대로 쓰면 값이 같아도 다른 답이다.
const hasVar = (n: Node) => varsOf(n).size > 0;
const isSum = (n: Node) => n.t === "b" && (n.op === "+" || n.op === "-");

// 곱의 인수들(문자가 든 것만, 정수 거듭제곱은 풀어서). 곱이 아니면 [식 전체].
function factorList(n: Node, out: Node[] = []): Node[] {
  if (n.t === "u" && n.op === "-") return factorList(n.a, out);
  if (n.t === "b" && n.op === "*") {
    factorList(n.a, out);
    factorList(n.b, out);
    return out;
  }
  if (n.t === "b" && n.op === "/" && !hasVar(n.b)) return factorList(n.a, out);
  if (n.t === "b" && n.op === "^" && n.b.t === "n" && n.b.v.im === 0 && Number.isInteger(n.b.v.re) && n.b.v.re > 0 && n.b.v.re <= 12) {
    for (let k = 0; k < n.b.v.re; k++) factorList(n.a, out);
    return out;
  }
  if (hasVar(n)) out.push(n);
  return out;
}

// 문자가 든 덧셈 묶음이 곱·거듭제곱·나눗셈·부호 안에 들어 있으면 전개된 꼴이 아니다.
function expanded(n: Node, inside = false): boolean {
  if (isSum(n)) {
    if (inside && hasVar(n)) return false;
    return expanded((n as { a: Node }).a, inside) && expanded((n as { b: Node }).b, inside);
  }
  if (n.t === "u") return n.op === "-" ? expanded(n.a, true) : !hasVar(n.a) || expanded(n.a, true);
  if (n.t === "b") return expanded(n.a, true) && expanded(n.b, true);
  return true;
}

const squareFree = (k: number) => {
  for (let d = 2; d * d <= k; d++) if (k % (d * d) === 0) return false;
  return true;
};

// key 와 값이 같은 sub 가 key 와 같은 꼴인가.
export function sameShape(key: string, sub: string): boolean {
  const kroots = [...key.matchAll(/√\(?(\d+)\)?/g)].map((m) => +m[1]);
  if (kroots.length && kroots.every(squareFree)) {
    if ([...sub.matchAll(/√\(?(\d+)\)?/g)].some((m) => !squareFree(+m[1]))) return false;
  }
  const kn = parseExpr(key);
  const sn = parseExpr(sub);
  if (!kn || !sn || !hasVar(kn)) return true;
  const kf = factorList(kn);
  const factored = kf.some(isSum);
  if (factored) {
    const sf = factorList(sn);
    if (sf.length !== kf.length) return false;
    const used = new Array(sf.length).fill(false);
    for (const f of kf) {
      const j = sf.findIndex((g, k) => !used[k] && proportional(f, g));
      if (j < 0) return false;
      used[j] = true;
    }
    return true;
  }
  if (expanded(kn)) return expanded(sn);
  return true;
}
