"use client";

// 학생 키패드 — 캔버스 KeypadRoot 그대로. 휴대폰 자판 대신 이 판이 뜬다(빼기·근호·분수가 한 손에).
export type PadKind = "number" | "root";

const NUMBER = ["7", "8", "9", "⌫", "4", "5", "6", "−", "1", "2", "3", "/", "0", ".", "√", "next"];
const ROOT = ["7", "8", "9", "⌫", "4", "5", "6", "−", "1", "2", "3", "+", "0", "/", "√", "next"];

function readout(v: string) {
  // √12 → 근호 위에 선을 긋는다. 보여 주기만 할 뿐, 서버로는 v 그대로 간다.
  const parts = v.split(/(√\d+)/g).filter(Boolean);
  return parts.map((p, i) =>
    p.startsWith("√") ? (
      <span key={i}>
        √<span style={{ borderTop: "1.5px solid var(--pine)", padding: "0 2px" }}>{p.slice(1)}</span>
      </span>
    ) : (
      <span key={i}>{p.replace(/-/g, "−")}</span>
    )
  );
}

export default function Keypad({
  kind, label, value, onChange, onNext, onClose,
}: {
  kind: PadKind; label: string; value: string;
  onChange: (v: string) => void; onNext: () => void; onClose: () => void;
}) {
  const keys = kind === "root" ? ROOT : NUMBER;
  function press(k: string) {
    if (k === "⌫") return onChange(value.slice(0, -1));
    if (k === "next") return onNext();
    if (k === "−") return onChange(value + "-");
    if (value.length >= 24) return;
    onChange(value + k);
  }
  return (
    <div className="p-pad-sheet" role="dialog" aria-label={`${label}번 답 키패드`}>
      <div className="p-pad-read">
        <span className="p-note" style={{ fontSize: 11 }}>{label}번 · 이렇게 읽었습니다</span>
        <span style={{ fontFamily: "var(--serif)", fontSize: 28, lineHeight: 1.2, minHeight: 34 }}>{readout(value)}</span>
        <button type="button" className="p-link-btn" style={{ position: "absolute", right: 12, top: 10 }} onClick={onClose}>닫기</button>
      </div>
      <div className="p-pad-keys">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            className={k === "next" ? "p-key p-key-next" : /\d|\./.test(k) ? "p-key" : "p-key p-key-op"}
            aria-label={k === "⌫" ? "지우기" : k === "next" ? "다음 칸" : k}
            onClick={() => press(k)}
          >
            {k === "⌫" ? "지움" : k === "next" ? "다음 칸" : k === "/" ? "분수" : k}
          </button>
        ))}
      </div>
    </div>
  );
}
