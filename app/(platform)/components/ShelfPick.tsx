"use client";

import { useState } from "react";
import { volumeOf } from "@/lib/platform/books";
import { SpineChip } from "./SpineChip";
import { COURSES, SCHOOL_LABEL, courseOrder, schoolOf, type School } from "@/lib/platform/courses";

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
  // 학교급 → 과정 → 출처. 과정은 지금 있는 책의 과정만 고를 수 있다.
  const [school, setSchool] = useState<School | "">("");
  const [course, setCourse] = useState("");
  const have = [...new Set(books.map((b) => b.subject ?? ""))].filter(Boolean).sort(courseOrder);
  const courses = (school ? COURSES.filter((c) => c.school === school).map((c) => c.name) : COURSES.map((c) => c.name)).concat(school ? [] : have.filter((h) => !schoolOf(h)));
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const shown = books
    .filter((b) => !school || schoolOf(b.subject ?? "") === school)
    .filter((b) => !course || b.subject === course)
    .filter((b) => !q || `${b.title} ${volumeOf(b)}`.includes(q.trim()));
  return (
    <form action={action} className="p-shelf" aria-label="다른 교재 출제">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="p-shelf-top">
        <h3 className="p-kicker" style={{ border: 0, padding: 0 }}>전체 교재 목록</h3>
        <label className="p-field p-shelf-q"><span className="sr-only">교재명 검색</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="교재명 검색" /></label>
      </div>
      <div className="p-shelf-filter">
        <div className="p-segs" role="group" aria-label="학교급">
          {(["", "중", "고"] as const).map((k) => (
            <label key={k || "all"}>
              <input type="radio" name="_school" checked={school === k} onChange={() => { setSchool(k); setCourse(""); }} />
              {k ? SCHOOL_LABEL[k] : "전체"}
            </label>
          ))}
        </div>
        <label className="p-field">
          <span className="sr-only">과정</span>
          <select value={course} onChange={(e) => setCourse(e.target.value)} aria-label="과정">
            <option value="">과정 전체</option>
            {courses.map((c) => (
              <option key={c} value={c} disabled={!have.includes(c)}>{c}{have.includes(c) ? "" : " · 아직 없음"}</option>
            ))}
          </select>
        </label>
      </div>
      {shown.length === 0 ? <p className="p-note" style={{ padding: "12px 0" }}>이 과정에는 아직 들어온 교재가 없습니다.</p> : null}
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
                    <span><SpineChip title={b.title} /><b>{b.title}</b>{volumeOf(b) ? <small> {volumeOf(b)}</small> : null}{b.layer && b.layer !== b.title ? <small> · {b.layer}</small> : null}</span>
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
