"use client";

import { useState } from "react";
import { issueManyAction } from "./actions";

// 교재 출제하기 — 사람 먼저(매쓰플랫 「교재 출제하기」 창). 반을 펼쳐 학생을 담고 한 번에 낸다.
// 이미 이 책을 가진 학생은 '출제됨'으로 꺼 두고, 숙제·재출제는 그 학생의 교재 탭에서 한다.
type Kid = { id: string; name: string; had: number }; // had = 이미 받은 가장 뒤 회차(0이면 아직)
type Klass = { id: string; name: string; kids: Kid[] };

export default function IssueForm({ bookId, title, classes }: { bookId: string; title: string; classes: Klass[] }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(classes[0]?.id ?? null);
  const flip = (ids: string[], on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      for (const id of ids) (on ? n.add(id) : n.delete(id));
      return n;
    });
  const total = classes.reduce((a, k) => a + k.kids.filter((x) => x.had).length, 0);

  return (
    <form action={issueManyAction} className="p-stack p-issue" style={{ gap: 12 }}>
      <input type="hidden" name="bookId" value={bookId} />
      {[...picked].map((id) => <input key={id} type="hidden" name="student" value={id} />)}
      <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <h2 className="p-h2">출제하기</h2>
        <span className="p-note">{total ? `가진 학생 ${total}명` : "아직 아무도 없음"}</span>
      </div>
      <p className="p-note" style={{ marginTop: -4 }}>반을 펼쳐 학생을 고릅니다. 「{title}」을 1회독으로 쥐여 줍니다.</p>
      {classes.length === 0 ? (
        <div className="p-empty"><span>아직 학생이 없습니다</span></div>
      ) : (
        <div className="p-stack">
          {classes.map((k) => {
            const free = k.kids.filter((x) => !x.had).map((x) => x.id);
            const all = free.length > 0 && free.every((id) => picked.has(id));
            const inK = k.kids.filter((x) => picked.has(x.id)).length;
            const isOpen = open === k.id;
            return (
              <div key={k.id} className="p-issue-k">
                <button type="button" className="p-issue-h" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k.id)}>
                  <b>{k.name}</b>
                  <span>{inK ? `${inK}명 고름 · ` : ""}{k.kids.length}명</span>
                </button>
                {isOpen && (
                  <div className="p-stack">
                    {free.length > 1 && (
                      <label className="p-check p-issue-row p-issue-all">
                        <input type="checkbox" checked={all} onChange={(e) => flip(free, e.target.checked)} />
                        <span>반 전체</span>
                      </label>
                    )}
                    {k.kids.map((x) => (
                      <label key={x.id} className="p-check p-issue-row" aria-disabled={x.had ? "true" : undefined}>
                        <input type="checkbox" disabled={!!x.had} checked={!!x.had || picked.has(x.id)} onChange={(e) => flip([x.id], e.target.checked)} />
                        <span>{x.name}</span>
                        {x.had ? <em>{x.had > 1 ? `${x.had}회독` : "출제됨"}</em> : null}
                      </label>
                    ))}
                    {k.kids.length === 0 && <p className="p-note" style={{ padding: "10px 0" }}>이 반에는 학생이 없습니다.</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button className="p-btn p-btn-wood" style={{ height: 44 }} disabled={!picked.size}>
        {picked.size ? `${picked.size}명에게 출제하기` : "학생을 고릅니다"}
      </button>
      <p className="p-note">숙제·재출제·출제 취소는 학생 › 교재 탭에서 합니다.</p>
    </form>
  );
}
