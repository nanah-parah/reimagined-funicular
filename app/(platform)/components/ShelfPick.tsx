"use client";

import { useState } from "react";
import { volumeOf } from "@/lib/platform/books";

// 「다른 교재 출제」 — 매쓰플랫의 「전체 교재 목록」처럼 여러 권을 골라 한 번에 출제한다.
type Book = { id: string; title: string; part: string; subject?: string; layer: string | null; kind: string; had: boolean };

export default function ShelfPick({
  books, action, hidden,
}: {
  books: Book[];
  action: (f: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const shown = books.filter((b) => !q || `${b.title} ${volumeOf(b)}`.includes(q.trim()));
  return (
    <form action={action} className="p-shelf" aria-label="다른 교재 출제">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="p-shelf-top">
        <h3 className="p-kicker" style={{ border: 0, padding: 0 }}>전체 교재 목록</h3>
        <label className="p-field p-shelf-q"><span className="sr-only">교재명 검색</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="교재명 검색" /></label>
      </div>
      {(["own", "market"] as const).map((k) => {
        const list = shown.filter((b) => b.kind === k);
        if (!list.length) return null;
        return (
          <div key={k} className="p-shelf-k">
            <span>{k === "own" ? "parah" : "시중교재"}</span>
            <ul>
              {list.map((b) => (
                <li key={b.id} data-had={b.had || undefined}>
                  <label className="p-check" style={{ alignItems: "center", flex: 1 }}>
                    <input type="checkbox" name="book" value={b.id} disabled={b.had} checked={picked.has(b.id)} onChange={() => toggle(b.id)} />
                    <span><b>{b.title}</b>{volumeOf(b) ? <small> {volumeOf(b)}</small> : null}{b.layer && b.layer !== b.title ? <small> · {b.layer}</small> : null}</span>
                  </label>
                  {b.had ? <em>출제됨</em> : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <div className="p-shelf-foot">
        <span>선택한 교재 <b>{picked.size}</b>권</span>
        <button className="p-btn p-btn-line" disabled={picked.size === 0}>출제하기</button>
      </div>
    </form>
  );
}
