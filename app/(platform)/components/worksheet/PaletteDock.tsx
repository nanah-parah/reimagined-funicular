"use client";

import { useState, type CSSProperties } from "react";

// 미리보기 옆 팔레트(원장 12-15): 누르는 즉시 미리보기의 색을 바꾸고(서버를 기다리지 않음), 그다음 주소도 따라 바뀐다.
// 견본은 넓게: 구조색 면 위에 번호·두 번째 낱말·옅은 면을 띠로.
export type DockPalette = { id: string; name: string; note: string; mood: string; ink: string; accent: string; moss: string; tint: string; vars: Record<string, string> };

export default function PaletteDock({ palettes, moods, current }: { palettes: DockPalette[]; moods: { key: string; label: string }[]; current: string }) {
  const [on, setOn] = useState(current);
  const now = palettes.find((p) => p.id === on) ?? palettes[0];
  const paint = (p: DockPalette) => {
    setOn(p.id);
    // 미리보기 종이에 바로 칠한다
    document.querySelectorAll<HTMLElement>(".ws-look .ws").forEach((el) => {
      for (const [k, v] of Object.entries(p.vars)) el.style.setProperty(k, v);
    });
  };
  return (
    <aside className="ws-dock" aria-label="팔레트">
      <p className="ws-dock-now">
        <b>{now?.name}</b>
        <span>{now?.note}</span>
      </p>
      {moods.map((m) => {
        const ps = palettes.filter((p) => p.mood === m.key);
        if (!ps.length) return null;
        return (
          <div key={m.key} className="ws-dock-mood" data-mood={m.key}>
            <span className="ws-dock-h">{m.label}</span>
            <div className="ws-dock-chips">
              {ps.map((p) => (
                <label key={p.id} title={p.name}>
                  <input type="radio" form="ws-builder" name="palette" value={p.id} checked={on === p.id} onChange={() => paint(p)} aria-label={p.name} />
                  <span className="ws-dock-chip" style={{ "--c-ink": p.ink, "--c-a": p.accent, "--c-m": p.moss, "--c-t": p.tint } as CSSProperties}>
                    <i />
                  </span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </aside>
  );
}
