"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cancelFromShelfAction, issueManyAction } from "./actions";
import { DlgHead } from "../../components/markParts";

// 교재 출제하기. 매쓰플랫 「교재 출제하기」 창과 같은 흐름(원장 12-16, 12-17):
// 학년 탭·반 탭 → 왼쪽 목록에서 학생 옆 + 로 오른쪽 「선택한 학생」에 담기 → 선택 완료.
// 이미 이 책을 가진 학생은 오른쪽 위에 '출제됨'으로 먼저 놓이고, − 를 누르면 확인 뒤 그 회차를 출제 취소한다.
// 창은 서가 한 장에 하나만 두고, 책 카드의 단추가 book 을 바꿔 연다.
export type Kid = { id: string; name: string; grade: string; klass: string };
export type Klass = { id: string; name: string; kids: Kid[] };
export type Holder = { student: string; issue: string; round: number };
export type IssueBook = { id: string; title: string; label: string; holders: Holder[] };

const GRADE_ORDER = ["초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3"];
const byGrade = (a: string, b: string) => {
  const i = GRADE_ORDER.indexOf(a), j = GRADE_ORDER.indexOf(b);
  return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b, "ko");
};
const roundWord = (r: number) => (r > 1 ? `${r}회독` : "출제됨");

export default function IssueForm({ book, classes, view, onClose }: { book: IssueBook | null; classes: Klass[]; view: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const askRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"grade" | "class">("grade");
  const [group, setGroup] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Holder | null>(null);

  // 서가가 책마다 key 를 바꿔 새로 그린다 — 그릴 때 책이 있으면 연다(상태는 처음 값에서 시작)
  const bookId = book?.id ?? "";
  useEffect(() => {
    if (bookId && !ref.current?.open) ref.current?.showModal();
  }, [bookId]);

  const kids = useMemo(() => {
    const seen = new Map<string, Kid>();
    for (const k of classes) for (const x of k.kids) if (!seen.has(x.id)) seen.set(x.id, x);
    return [...seen.values()];
  }, [classes]);
  const byId = useMemo(() => new Map(kids.map((x) => [x.id, x])), [kids]);
  const held = useMemo(() => new Map((book?.holders ?? []).map((h) => [h.student, h])), [book]);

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
  const free = pool.filter((x) => !held.has(x.id) && !picked.includes(x.id));
  const holders = [...held.values()].filter((h) => byId.has(h.student)).sort((a, b) => byId.get(a.student)!.name.localeCompare(byId.get(b.student)!.name, "ko"));

  const add = (ids: string[]) => setPicked((p) => [...p, ...ids.filter((id) => !p.includes(id))]);
  const drop = (id: string) => setPicked((p) => p.filter((x) => x !== id));
  const close = () => ref.current?.close();
  const askCancel = (h: Holder) => {
    setAsk(h);
    askRef.current?.showModal();
  };
  const askWho = ask ? byId.get(ask.student) : null;

  return (
    <dialog ref={ref} className="p-dlg p-iss" aria-label={book ? `「${book.title}」 교재 출제하기` : "교재 출제하기"} onClose={onClose}>
      {book && (
        <form action={issueManyAction} onSubmit={() => setBusy(true)}>
          <DlgHead title="교재 출제하기" close={close} />
          <input type="hidden" name="bookId" value={book.id} />
          <input type="hidden" name="view" value={view} />
          {picked.map((id) => <input key={id} type="hidden" name="student" value={id} />)}
          <p className="p-iss-book"><b>{book.title}</b><span>{book.label} · 새로 담은 학생은 1회독으로 출제</span></p>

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
                  const h = held.get(x.id);
                  const inCart = picked.includes(x.id);
                  return (
                    <li key={x.id} data-off={h || inCart ? "" : undefined}>
                      <span className="p-iss-who"><b>{x.name}</b><small>{tab === "grade" ? x.klass : x.grade}</small></span>
                      {h ? (
                        <em>{roundWord(h.round)}</em>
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
                <span>선택한 학생 <b>{holders.length + picked.length}</b>명</span>
                {picked.length > 0 && <button type="button" className="p-iss-clear" onClick={() => setPicked([])}>새로 담은 학생 빼기</button>}
              </div>
              <ul className="p-iss-list">
                {holders.length + picked.length === 0 && <li className="p-iss-none">왼쪽에서 + 를 누르면 여기에 담깁니다.</li>}
                {picked.map((id) => {
                  const x = byId.get(id);
                  if (!x) return null;
                  return (
                    <li key={id} data-new="">
                      <span className="p-iss-who"><b>{x.name}</b><small>{[x.grade, x.klass].filter(Boolean).join(" · ")}</small></span>
                      <button type="button" className="p-iss-pm" aria-label={`${x.name} 빼기`} onClick={() => drop(id)}>−</button>
                    </li>
                  );
                })}
                {holders.map((h) => {
                  const x = byId.get(h.student)!;
                  return (
                    <li key={h.issue}>
                      <span className="p-iss-who"><b>{x.name}</b><small>{[x.grade, x.klass].filter(Boolean).join(" · ")}</small></span>
                      <span className="p-iss-had">
                        <em>{roundWord(h.round)}</em>
                        <button type="button" className="p-iss-pm" data-k="cancel" aria-label={`${x.name} 출제 취소`} onClick={() => askCancel(h)}>−</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          <div className="p-iss-foot">
            <span className="p-note">숙제·재출제는 학생 › 교재 탭</span>
            <button type="button" className="p-btn p-btn-line" onClick={close}>닫기</button>
            <button className="p-btn p-iss-go" disabled={!picked.length || busy}>
              {picked.length ? `선택 완료 · ${picked.length}명` : "선택 완료"}
            </button>
          </div>
        </form>
      )}

      {/* 출제 취소 확인(매쓰플랫 「주의」 창과 같은 자리). 되돌릴 수 없어서 한 번 더 묻는다 */}
      <dialog ref={askRef} className="p-dlg p-iss-ask" aria-label="출제 취소 확인" onClose={() => setAsk(null)}>
        {ask && askWho && book && (
          <form action={cancelFromShelfAction}>
            <input type="hidden" name="issue" value={ask.issue} />
            <input type="hidden" name="bookId" value={book.id} />
            <input type="hidden" name="view" value={view} />
            <DlgHead title="출제 취소" close={() => askRef.current?.close()} />
            <p className="p-iss-ask-who"><b>{askWho.name}</b> · {book.title}{ask.round > 1 ? ` ${ask.round}회독` : ""}</p>
            <p className="p-note">이 회차에 낸 숙제가 모두 지워지고 되돌릴 수 없습니다. 학생이 낸 답과 유형분석 기록은 그대로 남습니다.</p>
            <div className="p-iss-foot">
              <button type="button" className="p-btn p-btn-line" onClick={() => askRef.current?.close()}>그대로 두기</button>
              <button className="p-btn p-iss-stop">출제 취소</button>
            </div>
          </form>
        )}
      </dialog>
    </dialog>
  );
}
