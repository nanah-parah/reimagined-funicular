"use client";

import { useState, type ReactNode } from "react";

// 범위 키패드 — 캔버스 KeypadRange. ① 모양 ② 끝값 ③ 부등호를 눌러 바꾼다.
// 학생이 부등호를 자판으로 찾지 않게 하고, 수직선으로 "이렇게 읽었습니다"를 돌려준다.
type Shape = "one" | "both" | "split" | "point" | "all" | "none";
type Op = "<" | "≤" | ">" | "≥";

const SHAPES: { id: Shape; label: string }[] = [
  { id: "one", label: "x < a" },
  { id: "both", label: "a < x < b" },
  { id: "split", label: "두 조각" },
  { id: "point", label: "x = a" },
  { id: "all", label: "모든 실수" },
  { id: "none", label: "해 없음" },
];

const KEYS = ["1", "2", "3", "4", "5", "−", "6", "7", "8", "9", "0", "/", "√", "⌫"];

type Pad = { shape: Shape; a: string; b: string; lop: Op; rop: Op };

const show = (v: string) => v.replace(/-/g, "−");

export function serialize(p: Pad): string {
  const { a, b, lop, rop } = p;
  switch (p.shape) {
    case "one": return a ? `x ${lop} ${a}` : "";
    case "both": return a && b ? `${a} ${lop} x ${rop} ${b}` : "";
    case "split": return a && b ? `x ${lop} ${a} 또는 x ${rop} ${b}` : "";
    case "point": return a ? `x = ${a}` : "";
    case "all": return "모든 실수";
    case "none": return "해 없음";
  }
}

// 이미 놓았던 답(다시 볼 때)을 판으로 되돌린다. 모르는 꼴이면 빈 판.
function restore(v: string): Pad {
  const base: Pad = { shape: "both", a: "", b: "", lop: "<", rop: "<" };
  const t = v.trim();
  if (t === "모든 실수") return { ...base, shape: "all" };
  if (t === "해 없음") return { ...base, shape: "none" };
  let m = t.match(/^x (<|≤) (\S+) 또는 x (>|≥) (\S+)$/);
  if (m) return { shape: "split", lop: m[1] as Op, a: m[2], rop: m[3] as Op, b: m[4] };
  m = t.match(/^(\S+) (<|≤) x (<|≤) (\S+)$/);
  if (m) return { shape: "both", a: m[1], lop: m[2] as Op, rop: m[3] as Op, b: m[4] };
  m = t.match(/^x (<|≤|>|≥) (\S+)$/);
  if (m) return { ...base, shape: "one", lop: m[1] as Op, a: m[2] };
  m = t.match(/^x = (\S+)$/);
  if (m) return { ...base, shape: "point", a: m[1] };
  return base;
}

function NumberLine({ p }: { p: Pad }) {
  // 모양만 보여 주는 수직선. 끝값의 실제 간격은 재지 않는다.
  const y = 30, L = 70, R = 248;
  const dot = (cx: number, closed: boolean, label: string) => (
    <g key={cx}>
      <circle cx={cx} cy={y} r={6} fill={closed ? "var(--pine)" : "var(--glass)"} stroke="var(--pine)" strokeWidth={2} />
      <text x={cx} y={y + 20} textAnchor="middle" fontFamily="var(--serif)" fontSize={12} fill="var(--pine)">{show(label) || "?"}</text>
    </g>
  );
  const bar = (x1: number, x2: number) => <path key={`${x1}-${x2}`} d={`M${x1} ${y} H${x2}`} stroke="var(--pine)" strokeWidth={4} />;
  const closed = (o: Op) => o === "≤" || o === "≥";
  const parts: ReactNode[] = [];
  if (p.shape === "all") parts.push(bar(8, 300));
  if (p.shape === "both") parts.push(bar(L, R), dot(L, closed(p.lop), p.a), dot(R, closed(p.rop), p.b));
  if (p.shape === "split") parts.push(bar(8, L), bar(R, 300), dot(L, closed(p.lop), p.a), dot(R, closed(p.rop), p.b));
  if (p.shape === "one") {
    const mid = 159, up = p.lop === "<" || p.lop === "≤";
    parts.push(up ? bar(8, mid) : bar(mid, 300), dot(mid, closed(p.lop), p.a));
  }
  if (p.shape === "point") parts.push(dot(159, true, p.a));
  return (
    <svg width="100%" height="52" viewBox="0 0 318 52" role="img" aria-label="수직선 미리보기" style={{ display: "block" }}>
      <path d={`M8 ${y} H306`} stroke="var(--steel)" strokeWidth={1} />
      <path d={`M300 ${y - 4} L308 ${y} L300 ${y + 4}`} stroke="var(--steel)" strokeWidth={1} fill="none" />
      {parts}
    </svg>
  );
}

export default function RangePad({
  label, value, hint, onChange, onNext, onClose,
}: {
  label: string; value: string; hint?: "boundary";
  onChange: (v: string) => void; onNext: () => void; onClose: () => void;
}) {
  const [p, setP] = useState<Pad>(() => restore(value));
  const [focus, setFocus] = useState<"a" | "b">("a");
  const twoEnds = p.shape === "both" || p.shape === "split";
  const noEnds = p.shape === "all" || p.shape === "none";

  function update(next: Pad) {
    setP(next);
    onChange(serialize(next));
  }
  function pick(shape: Shape) {
    if (shape === p.shape) return;
    const lop: Op = shape === "split" || shape === "both" || shape === "one" ? "<" : p.lop;
    const rop: Op = shape === "split" ? ">" : "<";
    setFocus("a");
    update({ shape, a: "", b: "", lop, rop });
  }
  function press(k: string) {
    if (noEnds) return;
    const cur = p[focus];
    let v = cur;
    if (k === "⌫") v = cur.slice(0, -1);
    else if (k === "−") v = cur + "-";
    else if (cur.length < 12) v = cur + k;
    update({ ...p, [focus]: v });
  }
  function next() {
    if (twoEnds && focus === "a") return setFocus("b");
    onNext();
  }
  const cycle = (o: Op, set: Op[]) => set[(set.indexOf(o) + 1) % set.length];
  const flipL = () => update({ ...p, lop: p.shape === "one" ? cycle(p.lop, ["<", "≤", ">", "≥"]) : cycle(p.lop, ["<", "≤"]) });
  const flipR = () => update({ ...p, rop: p.shape === "split" ? cycle(p.rop, [">", "≥"]) : cycle(p.rop, ["<", "≤"]) });

  const cell = (which: "a" | "b") => (
    <button
      type="button"
      className="p-range-end"
      aria-pressed={focus === which}
      aria-label={which === "a" ? "첫째 끝값" : "둘째 끝값"}
      onClick={() => setFocus(which)}
    >
      {show(p[which]) || " "}
    </button>
  );
  const op = (o: Op, onClick: () => void, side: string) => (
    <button type="button" className="p-range-op" aria-label={`${side} 부등호 바꾸기`} onClick={onClick}>{o}</button>
  );
  const x = <span className="p-range-x">x</span>;
  const read = serialize(p);

  return (
    <div className="p-pad-sheet" role="dialog" aria-label={`${label}번 답 — 범위`}>
      <div className="p-pad-read" style={{ gap: 6 }}>
        <span className="p-note" style={{ fontSize: 11 }}>{label}번 · ① 모양을 고르세요</span>
        <button type="button" className="p-link-btn" style={{ position: "absolute", right: 12, top: 8 }} onClick={onClose}>닫기</button>
        <div className="p-range-shapes">
          {SHAPES.map((s) => (
            <button key={s.id} type="button" aria-pressed={p.shape === s.id} onClick={() => pick(s.id)}>{s.label}</button>
          ))}
        </div>
      </div>

      {!noEnds && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
          <span className="p-note" style={{ fontSize: 11 }}>② 끝값을 쓰고 ③ 부등호를 눌러 고르세요</span>
          <div className="p-range-row">
            {p.shape === "both" && <>{cell("a")}{op(p.lop, flipL, "왼쪽")}{x}{op(p.rop, flipR, "오른쪽")}{cell("b")}</>}
            {p.shape === "one" && <>{x}{op(p.lop, flipL, "")}{cell("a")}</>}
            {p.shape === "point" && <>{x}<span className="p-range-x">=</span>{cell("a")}</>}
            {p.shape === "split" && (
              <>
                {x}{op(p.lop, flipL, "왼쪽")}{cell("a")}
                <span className="p-note" style={{ padding: "0 2px" }}>또는</span>
                {x}{op(p.rop, flipR, "오른쪽")}{cell("b")}
              </>
            )}
          </div>
        </div>
      )}

      <div className="p-range-read">
        <span className="p-note" style={{ fontSize: 11 }}>이렇게 읽었습니다 — {read ? show(read) : "끝값을 채워 주세요"}</span>
        <NumberLine p={p} />
      </div>

      {hint === "boundary" && (
        <div className="p-range-hint">
          <span className="p-kicker" style={{ color: "var(--moss)" }}>LAST TRY · BOUNDARY</span>
          <span>끝값과 모양은 맞습니다. 끝값이 들어가는지 다시 보세요.</span>
        </div>
      )}

      <div className="p-range-keys">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            className={/\d/.test(k) ? "p-key" : "p-key p-key-op"}
            disabled={noEnds}
            aria-label={k === "⌫" ? "지우기" : k === "/" ? "분수" : k}
            onClick={() => press(k)}
          >
            {k === "⌫" ? "지움" : k === "/" ? "분수" : k}
          </button>
        ))}
        <button type="button" className="p-key p-key-next" style={{ gridColumn: "span 4" }} onClick={next}>
          {twoEnds && focus === "a" ? "다음 끝값" : "다음 칸"}
        </button>
      </div>
    </div>
  );
}
