"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { saveSheetAction } from "@/app/(platform)/d/exams/actions";
import { fmtScore, readChoiceLine, type Verdict } from "@/lib/platform/schoolExam";

// OMR 입력 — 그 시험의 OMR 구성대로 그린다. 객관식은 동그라미를 누르거나 한 줄로(43521…, 0 은 무응답),
// 서답형은 학생이 적은 최종 답을 그대로. 저장하면 서버가 채점하고 판정이 옆에 붙는다.
// 판정이 이상하면(같은 값인데 꼴이 다른 답 등) '판정 바꾸기'로 선생님이 정한다.

type Item = { id: string; no: number; kind: string; label: string; choices: number; points: number };
type Mark = { submitted: string; verdict: Verdict; overridden: boolean };

const V_LABEL: Record<Verdict, string> = { correct: "맞음", wrong: "틀림", blank: "무응답", pending: "정답 미등록" };

export default function OmrEntry({
  prepId,
  examId,
  studentId,
  items,
  marks,
  takenOn,
  nextHref,
}: {
  prepId: string;
  examId: string;
  studentId: string;
  items: Item[];
  marks: Record<string, Mark>;
  takenOn: string;
  nextHref: string | null;
}) {
  const router = useRouter();
  const init = useMemo(() => Object.fromEntries(items.map((it) => [it.id, marks[it.id]?.submitted ?? ""])), [items, marks]);
  const [vals, setVals] = useState<Record<string, string>>(init);
  const [flip, setFlip] = useState<Record<string, Verdict | "">>(() => Object.fromEntries(items.filter((it) => marks[it.id]?.overridden).map((it) => [it.id, marks[it.id].verdict])));
  const [line, setLine] = useState("");
  const [state, action, pending] = useActionState(saveSheetAction, {});
  const dirty = items.some((it) => (vals[it.id] ?? "") !== (init[it.id] ?? ""));

  useEffect(() => {
    if (state.saved) router.refresh();
  }, [state.saved, router]);

  const obj = items.filter((it) => it.kind === "객관식");
  const ans = items.filter((it) => it.kind !== "객관식");
  const graded = Object.keys(marks).length > 0;
  const score = items.reduce((a, it) => a + (marks[it.id]?.verdict === "correct" ? it.points : 0), 0);
  const max = items.reduce((a, it) => a + it.points, 0);

  const applyLine = (t: string) => {
    setLine(t);
    const v = readChoiceLine(t);
    setVals((cur) => {
      const next = { ...cur };
      obj.forEach((it, k) => { if (k < v.length) next[it.id] = v[k]; });
      return next;
    });
  };

  // 다섯 줄씩 묶음(실제 OMR 카드처럼)
  const blocks: Item[][] = [];
  obj.forEach((it, k) => { if (k % 5 === 0) blocks.push([]); blocks[blocks.length - 1].push(it); });

  const verdictOf = (it: Item) => marks[it.id]?.verdict;

  return (
    <form action={action} className="xm-omr">
      <input type="hidden" name="prep" value={prepId} />
      <input type="hidden" name="exam" value={examId} />
      <input type="hidden" name="student" value={studentId} />
      {items.map((it) => <input key={it.id} type="hidden" name={`a_${it.id}`} value={vals[it.id] ?? ""} />)}
      {Object.entries(flip).map(([id, v]) => v && <input key={id} type="hidden" name={`o_${id}`} value={v} />)}

      <div className="xm-omr-top">
        <label className="p-field">
          본 날
          <input type="date" name="taken" defaultValue={takenOn} />
        </label>
        {obj.length > 0 && (
          <label className="p-field xm-grow">
            객관식 한 줄 ({obj.length}문항 · 0 은 무응답)
            <input value={line} onChange={(e) => applyLine(e.target.value)} placeholder="43521 24135 …" inputMode="numeric" autoFocus />
          </label>
        )}
        {graded && (
          <div className="xm-omr-score" aria-live="polite">
            <b>{fmtScore(score)}</b>
            <span>/ {fmtScore(max)}</span>
          </div>
        )}
      </div>

      {obj.length > 0 && (
        <div className="xm-card" aria-label="객관식 OMR">
          {blocks.map((b, bi) => (
            <div key={bi} className="xm-card-block">
              {b.map((it) => {
                const v = verdictOf(it);
                return (
                  <div key={it.id} className="xm-card-row" data-v={!dirty ? v : undefined}>
                    <span className="xm-card-no">{it.label}</span>
                    <span className="xm-card-bub" role="radiogroup" aria-label={`${it.label}번`}>
                      {Array.from({ length: it.choices }, (_, k) => String(k + 1)).map((c) => (
                        <button key={c} type="button" role="radio" aria-checked={vals[it.id] === c} onClick={() => setVals((cur) => ({ ...cur, [it.id]: cur[it.id] === c ? "" : c }))}>
                          {c}
                        </button>
                      ))}
                    </span>
                    <Judge it={it} v={!dirty ? v : undefined} flip={flip[it.id]} setFlip={(x) => setFlip((f) => ({ ...f, [it.id]: x }))} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {ans.length > 0 && (
        <div className="xm-ans-list" aria-label="서답형">
          {ans.map((it) => {
            const v = verdictOf(it);
            return (
              <div key={it.id} className="xm-ans-row" data-v={!dirty ? v : undefined}>
                <span className="xm-card-no">{it.label}</span>
                <input value={vals[it.id] ?? ""} onChange={(e) => setVals((cur) => ({ ...cur, [it.id]: e.target.value }))} placeholder="학생이 적은 최종 답 · 비우면 무응답" />
                <Judge it={it} v={!dirty ? v : undefined} flip={flip[it.id]} setFlip={(x) => setFlip((f) => ({ ...f, [it.id]: x }))} />
              </div>
            );
          })}
        </div>
      )}

      <div className="xm-save">
        <span className="p-note">채점은 OMR 과 서답형 답안에 적힌 최종 답만으로 합니다.</span>
        <span className="xm-gap" />
        {state.error && <span className="xm-err" role="alert">{state.error}</span>}
        {dirty && graded && <span className="p-muted">고친 답 · 저장하면 다시 채점</span>}
        <button className="p-btn p-btn-ember" disabled={pending} aria-busy={pending || undefined}>{pending ? "채점 중" : graded ? "다시 저장" : "저장하고 채점"}</button>
        {nextHref && graded && !dirty && <a className="p-btn-wood xm-next" href={nextHref}>다음 학생</a>}
      </div>
    </form>
  );
}

function Judge({ it, v, flip, setFlip }: { it: Item; v?: Verdict; flip?: Verdict | ""; setFlip: (x: Verdict | "") => void }) {
  if (!v) return <span className="xm-judge" />;
  const can = (v === "correct" || v === "wrong") && it.kind !== "객관식";
  return (
    <span className="xm-judge">
      <i data-v={v}>{V_LABEL[v]}</i>
      {flip ? <small>바꾼 판정</small> : null}
      {can && (
        <button type="button" className="p-link-btn" title={`${it.label}번 판정 바꾸기 · 저장해야 들어갑니다`} onClick={() => setFlip(flip ? "" : v === "correct" ? "wrong" : "correct")}>
          {flip ? "되돌리기" : "판정 바꾸기"}
        </button>
      )}
    </span>
  );
}
