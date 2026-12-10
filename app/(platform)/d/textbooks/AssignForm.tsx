"use client";

import { useActionState } from "react";
import { assignAction, type AssignState } from "./actions";

export default function AssignForm({
  bookId, classes, students,
}: { bookId: string; classes: { id: string; name: string }[]; students: { id: string; name: string; loginId: string }[] }) {
  const [state, action, pending] = useActionState<AssignState, FormData>(assignAction, { ok: false, message: "" });
  return (
    <form action={action} className="p-stack" style={{ gap: 10, background: "var(--paper-raised)", padding: 20, borderTop: "var(--line) solid var(--pine)" }}>
      <div className="p-kicker" style={{ borderBottom: 0, paddingBottom: 0 }}>ASSIGN</div>
      <input type="hidden" name="bookId" value={bookId} />
      <label className="p-field">
        누구에게
        <select name="target" required defaultValue="">
          <option value="" disabled>반이나 학생</option>
          {classes.length > 0 && (
            <optgroup label="반">
              {classes.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
            </optgroup>
          )}
          {students.length > 0 && (
            <optgroup label="학생 한 명">
              {students.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name} · {s.loginId}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      <div className="p-grid2">
        <label className="p-field">시작 번호<input name="from" placeholder="0099" inputMode="numeric" required /></label>
        <label className="p-field">끝 번호<input name="to" placeholder="0138" inputMode="numeric" /></label>
      </div>
      <div className="p-grid2" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)" }}>
        <label className="p-field">이름 — 선택<input name="title" placeholder="나머지정리 · 유형 21–25" /></label>
        <label className="p-field">기한<input name="due" type="date" /></label>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span role="status" className="p-note" style={{ color: state.ok ? "var(--moss)" : undefined }}>{state.message}</span>
        <button className="p-btn p-btn-wood" style={{ height: 36 }} disabled={pending}>과제로 내기</button>
      </div>
    </form>
  );
}
