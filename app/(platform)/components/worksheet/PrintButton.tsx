"use client";

// 브라우저 인쇄 창 — 'PDF로 저장'을 고르면 A4 PDF 가 된다.
export default function PrintButton({ label = "인쇄 · PDF로 저장" }: { label?: string }) {
  return (
    <button type="button" className="p-btn p-btn-ember" onClick={() => window.print()}>
      {label}
    </button>
  );
}
