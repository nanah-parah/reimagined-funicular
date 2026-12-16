"use client";

import { useState } from "react";

// 공개 진단 주소(사이트 첫 화면 /) 복사 — 상담 전에 학생·학부모에게 보내는 링크
export function CopyFormLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="dg-copy">
      <code className="p-mono">{url}</code>
      <button
        type="button"
        className="p-btn p-btn-wood"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setDone(true);
            setTimeout(() => setDone(false), 2000);
          } catch {
            /* 클립보드가 막히면 주소를 직접 골라 복사 */
          }
        }}
      >
        {done ? "복사됨" : "링크 복사"}
      </button>
    </span>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="p-btn p-btn-wood" onClick={() => window.print()}>
      인쇄 · PDF
    </button>
  );
}
