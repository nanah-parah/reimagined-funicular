"use client";

import { useActionState } from "react";
import { assignAction, type AssignState } from "../d/textbooks/actions";

// 반 전체에 숙제 — 매쓰플랫 「수업 › 반 [전체]」에서 내는 숙제. 반 학생 한 명 한 명에게 따로 놓이고,
// 아직 그 책을 갖지 않은 학생에게는 1회독 출제부터 한다. 한 학생만 다르게 줄 때는 그 학생의 교재 탭에서.
export default function ClassHomework({ classId, className, books }: { classId: string; className: string; books: { id: string; label: string; course: string }[] }) {
  const [state, action, pending] = useActionState<AssignState, FormData>(assignAction, { ok: false, message: "" });
  const courses = [...new Set(books.map((b) => b.course))];
  return (
    <form action={action} className="p-stack p-issue" style={{ gap: 10 }}>
      <input type="hidden" name="target" value={`c:${classId}`} />
      <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <h2 className="p-h2">{className} 전체에 숙제</h2>
        <span className="p-note">학생마다 따로 놓입니다</span>
      </div>
      <div className="p-grid2" style={{ gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.2fr)" }}>
        <label className="p-field">
          교재
          <select name="bookId" required defaultValue="">
            <option value="" disabled>교재 고르기</option>
            {courses.map((c) => (
              <optgroup key={c} label={c}>
                {books.filter((b) => b.course === c).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="p-field">시작 번호<input name="from" placeholder="0099" inputMode="numeric" required /></label>
        <label className="p-field">끝 번호<input name="to" placeholder="0138" inputMode="numeric" /></label>
        <label className="p-field">기한<input name="due" type="date" /></label>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span role="status" className="p-note" style={{ color: state.ok ? "var(--moss)" : state.message ? "var(--ember)" : undefined }}>{state.message}</span>
        <button className="p-btn p-btn-wood" style={{ height: 36 }} disabled={pending}>숙제 내기</button>
      </div>
    </form>
  );
}
