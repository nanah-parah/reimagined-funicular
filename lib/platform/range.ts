// 범위 답 읽기 — "−1 < x ≤ 2", "x<-1 또는 x>3", "x≠2", "-1/4≤k<2", "모든 실수", "해 없음".
// 변수는 글자 하나면 무엇이든 된다(x, k, a …). 변수 이름은 비교하지 않는다.
// 끝값을 수로 계산해 구간들의 합집합으로 바꾼 뒤 비교한다. 쓰는 순서·부등호 방향·끝값의 꼴(4/2 와 2)은 묻지 않는다.

export type Interval = { lo: number; loIn: boolean; hi: number; hiIn: boolean };

const EPS = 1e-9;

// 끝값 계산: 수, 소수, 분수, √, 괄호, + − * / ^. 못 읽으면 null.
export function evalEnd(raw: string): number | null {
  const s = raw.replace(/\s+/g, "").replace(/[−–—]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/");
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  function expr(): number {
    let v = term();
    while (peek() === "+" || peek() === "-") v = s[i++] === "+" ? v + term() : v - term();
    return v;
  }
  function term(): number {
    let v = unary();
    for (;;) {
      if (peek() === "*") { i++; v *= unary(); }
      else if (peek() === "/") { i++; v /= unary(); }
      else if (peek() === "(" || peek() === "√") v *= unary(); // 2√3, 2(1+√2)
      else return v;
    }
  }
  function unary(): number {
    if (peek() === "-") { i++; return -unary(); }
    if (peek() === "+") { i++; return unary(); }
    return power();
  }
  function power(): number {
    const b = atom();
    if (peek() === "^") { i++; return Math.pow(b, unary()); }
    return b;
  }
  function atom(): number {
    const c = peek();
    if (c === "(") {
      i++;
      const v = expr();
      if (s[i++] !== ")") throw new Error("paren");
      return v;
    }
    if (c === "√") {
      i++;
      const v = peek() === "(" ? atom() : num();
      if (v < 0) throw new Error("neg root");
      return Math.sqrt(v);
    }
    return num();
  }
  function num(): number {
    const m = s.slice(i).match(/^\d+(\.\d+)?/);
    if (!m) throw new Error("num");
    i += m[0].length;
    return Number(m[0]);
  }
  try {
    const v = expr();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function tidyRange(raw: string): string {
  return raw
    .trim()
    .replace(/^'/, "")
    .replace(/[−–—]/g, "-")
    .replace(/≤|=<|⩽/g, "<=")
    .replace(/≥|=>|⩾/g, ">=")
    .replace(/＜/g, "<")
    .replace(/＞/g, ">")
    .replace(/!=|=\/=|≠/g, "≠")
    .replace(/\s+/g, "")
    .toLowerCase();
}

const ALL = /^(모든실수|실수전체|[a-z]는모든실수|ℝ|-∞<[a-z]<∞)$/;
const isVar = (t: string) => /^[a-z]$/.test(t);
const NONE = /^(해없음|해가없다|해는없다|없음|없다|∅|공집합)$/;

// 한 조각(쉼표·또는 으로 나뉘기 전)을 구간 하나 또는 둘(≠)로.
function piece(p: string): Interval[] | null {
  if (ALL.test(p)) return [{ lo: -Infinity, loIn: false, hi: Infinity, hiIn: false }];
  if (NONE.test(p)) return [];
  if (p.includes("≠")) {
    const [l, r] = p.split("≠");
    const a = isVar(l) ? evalEnd(r) : isVar(r) ? evalEnd(l) : null;
    if (a === null) return null;
    return [
      { lo: -Infinity, loIn: false, hi: a, hiIn: false },
      { lo: a, loIn: false, hi: Infinity, hiIn: false },
    ];
  }
  const toks = p.split(/(<=|>=|<|>|=)/).filter((t) => t !== "");
  // 값 op 값 op 값 … 꼴이어야 하고 변수는 정확히 한 번
  if (toks.length !== 3 && toks.length !== 5) return null;
  const vals = toks.filter((_, k) => k % 2 === 0);
  const ops = toks.filter((_, k) => k % 2 === 1);
  if (vals.filter(isVar).length !== 1) return null;
  let lo = -Infinity, loIn = false, hi = Infinity, hiIn = false;
  for (let k = 0; k < ops.length; k++) {
    const L = vals[k], R = vals[k + 1], op = ops[k];
    if (!isVar(L) && !isVar(R)) return null;
    const xLeft = isVar(L);
    const v = evalEnd(xLeft ? R : L);
    if (v === null) return null;
    if (op === "=") {
      if (ops.length !== 1) return null;
      return [{ lo: v, loIn: true, hi: v, hiIn: true }];
    }
    const strict = op === "<" || op === ">";
    // x < v, v > x → 위끝 / x > v, v < x → 아래끝
    const upper = (xLeft && op.startsWith("<")) || (!xLeft && op.startsWith(">"));
    if (upper) { if (v < hi || (v === hi && strict)) { hi = v; hiIn = !strict; } }
    else if (v > lo || (v === lo && strict)) { lo = v; loIn = !strict; }
  }
  if (lo > hi + EPS || (Math.abs(lo - hi) < EPS && !(loIn && hiIn))) return [];
  return [{ lo, loIn, hi, hiIn }];
}

// 합집합으로 합치고 정렬. 읽지 못하면 null.
export function parseRange(raw: string): Interval[] | null {
  const s = tidyRange(raw);
  if (!s) return null;
  const chunks = s.split(/또는|or|,|，|∪|\|/).filter(Boolean);
  if (chunks.length === 0) return null;
  const all: Interval[] = [];
  for (const c of chunks) {
    const got = piece(c);
    if (!got) return null;
    all.push(...got);
  }
  all.sort((a, b) => a.lo - b.lo || Number(b.loIn) - Number(a.loIn));
  const out: Interval[] = [];
  for (const iv of all) {
    const last = out[out.length - 1];
    if (last && (iv.lo < last.hi - EPS || (Math.abs(iv.lo - last.hi) < EPS && (iv.loIn || last.hiIn)))) {
      if (iv.hi > last.hi + EPS) { last.hi = iv.hi; last.hiIn = iv.hiIn; }
      else if (Math.abs(iv.hi - last.hi) < EPS) last.hiIn = last.hiIn || iv.hiIn;
      if (Math.abs(iv.lo - last.lo) < EPS) last.loIn = last.loIn || iv.loIn;
    } else out.push({ ...iv });
  }
  return out;
}

const same = (a: number, b: number) => (a === b ? true : Math.abs(a - b) < EPS * Math.max(1, Math.abs(a)));

export function rangeEqual(a: Interval[], b: Interval[], ignoreEnds = false): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, k) => {
    const y = b[k];
    if (!same(x.lo, y.lo) || !same(x.hi, y.hi)) return false;
    return ignoreEnds || ((x.loIn === y.loIn || x.lo === -Infinity) && (x.hiIn === y.hiIn || x.hi === Infinity));
  });
}

// 다시 볼 때 건네는 귀띔 하나. 끝값과 모양은 맞고 끝값 포함만 다르면 "boundary".
export function rangeHint(answer: string, submitted: string): "boundary" | null {
  const a = parseRange(answer);
  const b = parseRange(submitted);
  if (!a || !b) return null;
  return !rangeEqual(a, b) && rangeEqual(a, b, true) ? "boundary" : null;
}

// 범위 키패드로 칠 수 있는 정답인가 — 한 구간·반직선·한 점·두 반직선(x<a 또는 x>b)·모든 실수·해 없음, 끝값은 수·분수·√·빼기만.
// 아니면(점 여럿, 두 토막, 1+√5 같은 끝값, 식의 범위) 학생은 글자판으로 쓴다.
export function padFits(key: string): boolean {
  const iv = parseRange(key);
  if (!iv) return false;
  const rest = key
    .replace(/모든\s*실수|해\s*(가|는)?\s*없(음|다)/g, "")
    .replace(/또는|or/g, "")
    .replace(/[a-zA-Z<>≤≥=\s]|<=|>=/g, "");
  if (!/^[0-9./√\-−]*$/.test(rest)) return false;
  if (iv.length <= 1) return true;
  return iv.length === 2 && iv[0].lo === -Infinity && iv[1].hi === Infinity;
}
