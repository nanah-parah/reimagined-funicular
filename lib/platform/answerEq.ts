// 정답과 학생 답이 같은 답인가 — 정답이 있는 문항은 언제나 맞음·틀림으로 끝낸다(선생님 확인으로 넘기지 않는다).
// 식은 값으로(mathEq), 여러 답은 이름표·순서를 가려서, 행렬은 칸마다, 방정식은 상수배까지, 부등식은 양의 상수배까지 같은 것으로 본다.
// 서버 채점 전용.

import { diffNode, exprEq, nodeOf, norm, parses, proportional, sameShape } from "./mathEq";

const OPEN = "([⟦";
const CLOSE = ")]⟧";

// 괄호 밖의 구분자로 나눈다.
function splitTop(s: string, seps: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (OPEN.includes(c)) depth++;
    if (CLOSE.includes(c)) depth--;
    if (depth === 0 && seps.includes(c)) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

const RELS = "=<>≤≥≠";
function splitRel(s: string): { parts: string[]; ops: string[] } {
  const parts: string[] = [];
  const ops: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (OPEN.includes(c)) depth++;
    if (CLOSE.includes(c)) depth--;
    if (depth === 0 && RELS.includes(c)) {
      parts.push(cur);
      ops.push(c);
      cur = "";
      continue;
    }
    cur += c;
  }
  parts.push(cur);
  return { parts, ops };
}

const FLIP: Record<string, string> = { "<": ">", ">": "<", "≤": "≥", "≥": "≤", "=": "=", "≠": "≠" };

const isLabel = (s: string) =>
  /^[a-zα-ω]$/.test(s) || /^[a-z]\([a-z]\)$/.test(s) || /^[a-z]_?\d$/.test(s) || /^[가-힣][가-힣]*$/.test(s) || /^\(\d+\)$/.test(s) || /^[①-⑩]$/.test(s);

// 글자 답 비교용: 띄어쓰기·문장 부호·끝맺음·'제'·로마 숫자를 지운다.
export function textKey(s: string): string {
  let t = s.replace(/[.,!?;:'"`~]/g, "");
  t = t.replace(/^(답|정답)/, "");
  t = t.replace(/(이다|입니다|임|이에요|예요)$/, "");
  t = t.replace(/(iv|iii|ii|i)(?=사분면)/, (m) => String({ i: 1, ii: 2, iii: 3, iv: 4 }[m as "i"]));
  t = t.replace(/^제(?=\d)/, "");
  t = t.replace(/(은|는|이|가)(?=(없|있|모든|무수|같|아니|다르|존재))/g, "");
  return t;
}

// 글로 쓴 답: 수식 조각은 차례대로 모두 같아야 하고, 한글 낱말(조사를 뗀 것)은 정답의 것이 모두 들어 있어야 한다. 부정(아니·없)도 같아야 한다.
const PARTICLE = /(으로|이고|이며|이다|에서|의|가|이|은|는|을|를|인|에|와|과|로|도)$/;
function hangulWords(raw: string): string[] {
  return (raw.replace(/(은|는|이|가)(?=\s*(없|있|모든|무수|같|아니|다르|존재))/g, " ").match(/[가-힣]+/g) ?? []).map((w) => (w.length > 1 ? w.replace(PARTICLE, "") : w)).filter(Boolean);
}
const mathRuns = (s: string) => norm(s).split(/[가-힣]+/).map((x) => x.replace(/^[,.;:]+|[,.;:]+$/g, "")).filter(Boolean);
const NEG = /(아니|않|없|못)/;
function sentenceEq(rawKey: string, rawSub: string): boolean {
  if (NEG.test(rawKey) !== NEG.test(rawSub)) return false;
  const km = mathRuns(rawKey);
  const sm = mathRuns(rawSub);
  if (km.length !== sm.length || !km.every((m, k) => m === sm[k] || itemEq(m, sm[k]))) return false;
  const k = hangulWords(rawKey);
  const s = hangulWords(rawSub);
  const has = (w: string) => s.some((x) => x === w || (x.length > 1 && w.length > 1 && (x.startsWith(w) || w.startsWith(x))));
  return k.length > 0 && k.every(has);
}

// ○·× 같은 기호 답
function symbolOf(raw: string): string | null {
  const t = raw.trim();
  if (/^(○|◯|⭕|O|o|참|맞다|T)$/.test(t)) return "o";
  if (/^(×|✕|✗|X|x|거짓|틀리다|F)$/.test(t)) return "x";
  return null;
}

const noVars = (s: string) => !/[a-zα-ω]/.test(s.replace(/i/g, ""));
// 15km, 12개, 30° 처럼 단위를 붙인 수
function stripUnit(s: string): string {
  return s.replace(/(°|도|[가-힣]+|cm\^?\d?|mm|km|m\^?\d?|kg|g)$/, "");
}

// 값 하나(식·수·행렬·글자)
function valEq(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.includes("⟦") || b.includes("⟦")) return matrixEq(a, b);
  const r = exprEq(a, b);
  if (r !== null) {
    if (r) return sameShape(a, b);
    if (noVars(a)) {
      const r2 = exprEq(a, stripUnit(b));
      if (r2) return true;
    }
    return false;
  }
  if (noVars(a) && parses(a)) {
    const r2 = exprEq(a, stripUnit(b));
    if (r2 !== null) return r2;
  }
  if (textKey(a) === textKey(b)) return true;
  if (splitRel(a).ops.length && splitRel(b).ops.length) return itemEq(a, b);
  return /[가-힣]{2,}/.test(a) ? sentenceEq(a, b) : false;
}

function labelEq(a: string, b: string): boolean {
  if (a === b || textKey(a) === textKey(b)) return true;
  if (/[가-힣]/.test(a) || /[가-힣]/.test(b)) return false;
  if (splitRel(a).ops.length || splitRel(b).ops.length) return itemEq(a, b);
  return exprEq(a, b) === true;
}

// "x=3", "몫: 2x-1", "답 3" → 이름표와 값
function labelSplit(s: string): { label: string; val: string } | null {
  const c = splitTop(s, ":");
  if (c.length === 2 && c[0]) return { label: c[0], val: c[1] };
  const r = splitRel(s);
  if (r.ops.length === 1 && r.ops[0] === "=" && isLabel(r.parts[0])) return { label: r.parts[0], val: r.parts[1] };
  return null;
}

function itemEq(K: string, S: string): boolean {
  if (K === S || textKey(K) === textKey(S)) return true;
  const kl = splitTop(K, ":");
  if (kl.length === 2 && kl[0]) {
    const sl = labelSplit(S);
    if (sl && !labelEq(kl[0], sl.label)) return false;
    return valEq(kl[1], sl ? sl.val : S);
  }
  const rk = splitRel(K);
  const rs = splitRel(S);
  if (rk.ops.length === 0) {
    if (rs.ops.length === 0) return valEq(K, S);
    const sl = labelSplit(S);
    return sl ? valEq(K, sl.val) : false;
  }
  if (rk.ops.length === 1 && rk.ops[0] === "=" && isLabel(rk.parts[0])) {
    const kv = rk.parts[1];
    if (rs.ops.length === 0) return valEq(kv, S);
    if (rs.ops.length === 1 && rs.ops[0] === "=") {
      if (labelEq(rk.parts[0], rs.parts[0])) return valEq(kv, rs.parts[1]);
      if (labelEq(rk.parts[0], rs.parts[1])) return valEq(kv, rs.parts[0]);
    }
    return false;
  }
  if (rk.ops.length === 1 && rk.ops[0] === "=") {
    // 방정식: 양변을 옮긴 식이 상수배면 같은 방정식. '= 0' 을 빼고 써도 받는다.
    const kd = diffNode(rk.parts[0], rk.parts[1]);
    const sd = rs.ops.length === 0 ? nodeOf(S) : rs.ops.length === 1 && rs.ops[0] === "=" ? diffNode(rs.parts[0], rs.parts[1]) : null;
    if (kd && sd) return proportional(kd, sd);
    return false;
  }
  if (rk.ops.length === 1) {
    if (rs.ops.length !== 1) return false;
    const op = rk.ops[0];
    let [c, d] = rs.parts;
    let so = rs.ops[0];
    if (so !== op && FLIP[so] === op) {
      [c, d] = [d, c];
      so = op;
    }
    if (so !== op) return false;
    const kd = diffNode(rk.parts[0], rk.parts[1]);
    const sd = diffNode(c, d);
    if (kd && sd) return proportional(kd, sd, op !== "≠");
    return false;
  }
  // a < x ≤ b 처럼 이어진 것: 마디마다 같게(거꾸로 쓴 것도)
  if (rs.ops.length !== rk.ops.length) return false;
  const same = (parts: string[], ops: string[]) => ops.every((o, k) => o === rk.ops[k]) && parts.every((p, k) => valEq(rk.parts[k], p));
  return same(rs.parts, rs.ops) || same([...rs.parts].reverse(), [...rs.ops].reverse().map((o) => FLIP[o]));
}

// ── 여러 답 ───────────────────────────────────────────
type Part = { label: string | null; vals: string[] };
function listParts(s: string): Part[] {
  let t = s;
  if (/^(\(\d+\)|[①-⑩])/.test(t)) t = t.replace(/\((\d+)\)/g, ",($1):").replace(/([①-⑩])/g, ",$1:");
  return splitTop(t, ",")
    .filter((x) => x !== "")
    .map((seg) => {
      let label: string | null = null;
      let val = seg;
      const cond = seg.match(/^(.+?)(이면|일때|이라면|라면)(.+)$/);
      const l = labelSplit(seg);
      if (cond) [label, val] = [cond[1], cond[3]];
      else if (l) [label, val] = [l.label, l.val];
      else {
        // α+β+γ=4 처럼 왼쪽이 식인 것도 이름표로
        const r = splitRel(seg);
        if (r.ops.length === 1 && r.ops[0] === "=" && r.parts[0] && r.parts[1]) [label, val] = [r.parts[0], r.parts[1]];
      }
      const r = splitRel(val);
      // 값 쪽의 ± 는 값 여럿
      const vals = r.ops.length === 0 && !val.includes("⟦") ? expand(val) : [val];
      return { label, vals };
    });
}
function expand(v: string): string[] {
  const k = v.search(/[±∓]/);
  if (k < 0) return [v];
  const plus = v[k] === "±";
  const rest = v.slice(k + 1);
  return [...expand(v.slice(0, k) + (plus ? "+" : "-") + rest), ...expand(v.slice(0, k) + (plus ? "-" : "+") + rest)];
}
function multisetEq(as: string[], bs: string[]): boolean {
  if (as.length !== bs.length) return false;
  const used = new Array(bs.length).fill(false);
  for (const a of as) {
    const j = bs.findIndex((b, k) => !used[k] && valEq(a, b));
    if (j < 0) return false;
    used[j] = true;
  }
  return true;
}
const JAMO_ONLY = /^[ㄱ-ㅎ,]+$/;
function listEq(K: string, S: string): boolean {
  if (JAMO_ONLY.test(K)) {
    if (!JAMO_ONLY.test(S)) return false;
    const set = (x: string) => [...new Set(x.replace(/,/g, ""))].sort().join("");
    return set(K) === set(S);
  }
  const kp = listParts(K);
  const sp = listParts(S);
  const klabels = [...new Set(kp.map((p) => p.label))];
  if (klabels.length <= 1) {
    const L = klabels[0] ?? null;
    if (sp.some((p) => p.label !== null && !(L !== null && labelEq(p.label, L)))) return false;
    return multisetEq(kp.flatMap((p) => p.vals), sp.flatMap((p) => p.vals));
  }
  // 1) 이름표를 단 답은 같은 이름표의 정답과 (같은 이름표가 여럿이면 값을 모아서)
  const usedK = new Array(kp.length).fill(false);
  const labeled = sp.filter((p) => p.label !== null);
  const groupsS: { label: string; vals: string[] }[] = [];
  for (const p of labeled) {
    const g = groupsS.find((x) => labelEq(x.label, p.label!));
    if (g) g.vals.push(...p.vals);
    else groupsS.push({ label: p.label!, vals: [...p.vals] });
  }
  for (const g of groupsS) {
    const idx = kp.map((p, k) => (p.label !== null && !usedK[k] && labelEq(p.label, g.label) ? k : -1)).filter((k) => k >= 0);
    if (idx.length === 0) return false;
    if (!multisetEq(idx.flatMap((k) => kp[k].vals), g.vals)) return false;
    idx.forEach((k) => (usedK[k] = true));
  }
  // 2) 이름표 없는 답은 남은 정답과 — 차례대로, 아니면 순서 없이
  const restK = kp.filter((_, k) => !usedK[k]);
  const restS = sp.filter((p) => p.label === null);
  if (restK.length !== restS.length) return false;
  if (restK.every((p, k) => multisetEq(p.vals, restS[k].vals))) return true;
  // 순서 없이는 정답 쪽에도 이름표가 없을 때만 (a=2, b=-3 을 -3, 2 로 쓰면 틀림)
  if (restK.some((p) => p.label !== null)) return false;
  const used = new Array(restS.length).fill(false);
  for (const p of restK) {
    const j = restS.findIndex((q, n) => !used[n] && multisetEq(p.vals, q.vals));
    if (j < 0) return false;
    used[j] = true;
  }
  return true;
}

// ── 또는 ──────────────────────────────────────────────
function oneEq(K: string, S: string): boolean {
  return splitTop(K, ",").length > 1 ? listEq(K, S) : itemEq(K, S);
}
function altEq(K: string, S: string): boolean {
  const ka = K.split("또는").filter(Boolean);
  let sa = S.split(/또는|or/).filter(Boolean);
  if (sa.length === 1 && ka.every((k) => splitTop(k, ",").length === 1)) sa = splitTop(S, ",").filter(Boolean);
  if (ka.length !== sa.length) return false;
  const used = new Array(sa.length).fill(false);
  for (const k of ka) {
    const j = sa.findIndex((s, n) => !used[n] && oneEq(k, s));
    if (j < 0) return false;
    used[j] = true;
  }
  return true;
}

// ── 행렬 ──────────────────────────────────────────────
const mats = (s: string) => [...s.matchAll(/⟦([^⟧]*)⟧/g)].map((m) => m[1].split(";").map((r) => r.split(",")));
const skel = (s: string) => s.replace(/⟦[^⟧]*⟧/g, "#");
function matrixEq(K: string, S: string, raw?: string): boolean {
  let s = S;
  if (!s.includes("⟦") && raw && raw.includes(";")) s = norm("(" + raw.replace(/^\s*[A-Za-z]\s*=\s*/, "") + ")");
  const km = mats(K);
  const sm = mats(s);
  if (km.length === 0 || km.length !== sm.length) return false;
  const ks = skel(K);
  const ss = skel(s);
  const bare = /^[#,]*$/.test(ss) && ss.replace(/,/g, "").length === km.length;
  if (!(ks === ss || bare || ks.replace(/^[a-z]=/, "") === ss)) return false;
  return km.every((m, k) => {
    const n = sm[k];
    return m.length === n.length && m.every((row, r) => row.length === n[r].length && row.every((cell, c) => valEq(cell, n[r][c])));
  });
}

// 정답이 있으면 언제나 참·거짓으로 끝난다.
export function sameAnswer(key: string, submitted: string): boolean {
  const K = norm(key);
  const S = norm(submitted);
  if (!S) return false;
  if (K === S || textKey(K) === textKey(S)) return true;
  const sym = symbolOf(key);
  if (sym) return symbolOf(submitted) === sym;
  if (K.includes("또는") && altEq(K, S)) return true;
  else if (K.includes("⟦")) {
    if (matrixEq(K, S, submitted)) return true;
  } else if (splitTop(K, ",").length > 1 || /^(\(\d+\)|[①-⑩])/.test(K) || JAMO_ONLY.test(K)) {
    if (listEq(K, S)) return true;
  } else if (itemEq(K, S)) return true;
  else if (splitTop(S, ",").length > 1 && listEq(K, S)) return true;
  // 정답이 글(한글 문장)이면 낱말로
  return /[가-힣]{2,}/.test(key) && !parses(K) ? sentenceEq(key, submitted) : false;
}
