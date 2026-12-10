"use client";

import { useActionState } from "react";
import { checkAction, type CheckState } from "./actions";

const WORD = { correct: "맞음", wrong: "틀림", pending: "선생님 확인" } as const;

// 채점기 시험 — 학생이 넣을 답을 대신 넣어 보고 판정만 본다.
export default function CheckForm({ bookId }: { bookId: string }) {
  const [state, action, pending] = useActionState<CheckState, FormData>(checkAction, { message: "" });
  return (
    <form action={action} className="p-stack" style={{ gap: 10, background: "var(--paper-raised)", padding: 20, borderTop: "var(--line) solid var(--pine)" }}>
      <div className="p-kicker" style={{ borderBottom: 0, paddingBottom: 0 }}>TRY THE GRADER</div>
      <input type="hidden" name="bookId" value={bookId} />
      <div className="p-grid2" style={{ gridTemplateColumns: "84px minmax(0,1fr)" }}>
        <label className="p-field">번호<input name="no" placeholder="0281" /></label>
        <label className="p-field">학생 답<input name="submitted" placeholder="9" /></label>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span role="status" style={{ fontSize: 13 }}>
          {state.verdict && <b style={{ color: state.verdict === "correct" ? "var(--moss)" : "var(--pine)" }}>{WORD[state.verdict]}</b>}
          {state.message && <span className="p-muted"> {state.message}</span>}
        </span>
        <button className="p-btn p-btn-wood" style={{ height: 36 }} disabled={pending}>판정 보기</button>
      </div>
      <p className="p-note">정답은 이 칸에도 보이지 않습니다. 학생 화면과 같은 판정만 돌려줍니다.</p>
    </form>
  );
}
