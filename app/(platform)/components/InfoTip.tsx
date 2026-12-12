"use client";

import { useEffect, useRef } from "react";

// 칸 제목 옆 i(원장 12-12, 매쓰플랫 안내 말풍선을 parah 식으로): 누르면 반투명 안내 창, 바깥을 누르거나 Esc 면 닫힌다.
// 글은 합니다체, 짧은 점 목록.
export function InfoTip({ label, title, lines, align = "left" }: { label: string; title?: string; lines: string[]; align?: "left" | "right" }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={ref} className="p-info" data-align={align}>
      <summary aria-label={`${label} 안내`}>i</summary>
      <div role="note">
        {title && <b>{title}</b>}
        <ul>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}
