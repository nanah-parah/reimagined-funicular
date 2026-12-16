"use client";

import { useMemo, useRef, useState } from "react";
import { issueManyAction } from "./actions";
import { DlgHead } from "../../components/markParts";

// 교재 출제하기. 매쓰플랫 「교재 출제하기」 창과 같은 흐름(원장 12-16):
// 학년 탭·반 탭 → 왼쪽 목록에서 학생 옆 + 로 오른쪽 「선택한 학생」에 담기 → 선택 완료.
// 이미 이 책을 가진 학생은 회차만 보이고 담지 않는다. 숙제·재출제·출제 취소는 그 학생의 교재 탭에서.
type Kid = { id: string; name: string; grade: string; klass: string; had: number }; // had = 이미 받은 가장 뒤 회차(0이면 아직)
type Klass = { id: string; name: string; kids: Kid[] };

const GRADE_ORDER = ["초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3"];
const byGrade = (a: string, b: string) => {
  const i = GRADE_ORDER.indexOf(a), j = GRADE_ORDER.indexOf(b);
  return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b, "ko");
};

export default function IssueForm({ bookId, title, classes, holding }: { bookId: string; title: string; classes: Klass[]; holding: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"grade" | "class">("grade");
  const [group, setGroup] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const kids = useMemo(() => {
    const seen = new Map<string, Kid>();
    for (const k of classes) for (const x of k.kids) if (!seen.has(x.id)) seen.set(x.id, x);
    return [...seen.values()];
  }, [classes]);
  const byId = useMemo(() => new Map(kids.map((x) => [x.id, x])), [kids]);

  // 갈래: 학년 탭은 학년마다, 반 탭은 반마다. 맨 앞은 '전체'.
  const groups = useMemo(() => {
    if (tab === "grade") {
      const gs = [...new Set(kids.map((x) => x.grade || "학년 없음"))].sort(byGrade);
      return gs.map((g) => ({ key: g, label: g, list: kids.filter((x) => (x.grade || "학년 없음") === g) }));
    }
    return classes.map((k) => ({ key: k.id, label: k.name, list: k.kids }));
  }, [tab, kids, classes]);
  const cur = groups.find((g) => g.key === group);
  const pool = (cur ? cur.list : kids)
    .filter((x) => !q.trim() || x.name.includes(q.trim()))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const free = pool.filter((x) => !x.had && !picked.includes(x.id));

  const add = (ids: string[]) => setPicked((p) => [...p, ...ids.filter((id) => !p.includes(id))]);
  const drop = (id: string) => setPicked((p) => p.filter((x) => x !== id));
  const open = () => {
    setPicked([]);
    setQ("");
    setGroup("");
    setBusy(false);
    ref.current?.showModal();
  };

  return (
    <>
      <button type="button" className="p-btn p-iss-open" onClick={open}>출제하기</button>
      <dialog ref={ref} className="p-dlg p-iss" aria-label={`「${title}」 교재 출제하기`}>
        <form action={issueManyAction} onSubmit={() => setBusy(true)}>
          <DlgHead title="교재 출제하기" close={() => ref.current?.close()} />
          <input type="hidden" name="bookId" value={bookId} />
          {picked.map((id) => <input key={id} type="hidden" name="student" value={id} />)}
          <p className="p-iss-book"><b>{title}</b><span>{holding ? `가진 학생 ${holding}명` : "아직 아무도 없음"} · 1회독으로 출제</span></p>

          <div className="p-iss-cols">
            <section className="p-iss-pane" aria-label="학생 목록">
              <div className="p-iss-tabs" role="tablist">
                {(["grade", "class"] as const).map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setGroup(""); }}>
                    {t === "grade" ? "학년" : "반"}
                  </button>
                ))}
              </div>
              <div className="p-iss-chips" role="group" aria-label={tab === "grade" ? "학년" : "반"}>
                <button type="button" aria-pressed={!group} onClick={() => setGroup("")}>전체</button>
                {groups.map((g) => (
                  <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>
                    {g.label}<small>{g.list.length}</small>
                  </button>
                ))}
              </div>
              <div className="p-iss-bar">
                <label className="p-iss-q"><span className="sr-only">학생 이름 검색</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 검색" /></label>
                <button type="button" className="p-iss-all" disabled={!free.length} onClick={() => add(free.map((x) => x.id))}>
                  {free.length ? `${free.length}명 모두 담기` : "모두 담음"}
                </button>
              </div>
              <ul className="p-iss-list">
                {pool.length === 0 && <li className="p-iss-none">{q.trim() ? "맞는 이름이 없습니다." : "학생이 없습니다."}</li>}
                {pool.map((x) => {
                  const inCart = picked.includes(x.id);
                  return (
                    <li key={x.id} data-off={x.had || inCart ? "" : undefined}>
                      <span className="p-iss-who"><b>{x.name}</b><small>{tab === "grade" ? x.klass : x.grade}</small></span>
                      {x.had ? (
                        <em>{x.had > 1 ? `${x.had}회독` : "출제됨"}</em>
                      ) : (
                        <button type="button" className="p-iss-pm" aria-label={inCart ? `${x.name} 담김` : `${x.name} 담기`} disabled={inCart} onClick={() => add([x.id])}>
                          {inCart ? "✓" : "+"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="p-iss-pane p-iss-cart" aria-label="선택한 학생">
              <div className="p-iss-cart-h">
                <span>선택한 학생 <b>{picked.length}</b>명</span>
                {picked.length > 0 && <button type="button" className="p-iss-clear" onClick={() => setPicked([])}>모두 빼기</button>}
              </div>
              <ul className="p-iss-list">
                {picked.length === 0 && <li className="p-iss-none">왼쪽에서 + 를 누르면 여기에 담깁니다.</li>}
                {picked.map((id) => {
                  const x = byId.get(id);
                  if (!x) return null;
                  return (
                    <li key={id}>
                      <span className="p-iss-who"><b>{x.name}</b><small>{[x.grade, x.klass].filter(Boolean).join(" · ")}</small></span>
                      <button type="button" className="p-iss-pm" aria-label={`${x.name} 빼기`} onClick={() => drop(id)}>−</button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          <div className="p-iss-foot">
            <span className="p-note">숙제·재출제·출제 취소는 학생 › 교재 탭</span>
            <button type="button" className="p-btn p-btn-line" onClick={() => ref.current?.close()}>취소</button>
            <button className="p-btn p-iss-go" disabled={!picked.length || busy}>
              {picked.length ? `선택 완료 · ${picked.length}명` : "선택 완료"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
