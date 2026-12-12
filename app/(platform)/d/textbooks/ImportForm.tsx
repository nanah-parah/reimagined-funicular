"use client";

import { useActionState, useState } from "react";
import { importAction, type ImportState } from "./actions";
import { COURSES, DEFAULT_COURSE, SCHOOL_LABEL } from "@/lib/platform/courses";

export default function ImportForm({ books, current }: { books: { id: string; label: string }[]; current?: string }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importAction, { ok: false, message: "" });
  const [bookId, setBookId] = useState(current ?? "");

  return (
    <form action={action} className="p-form">
      <h2 className="p-title" style={{ fontSize: 20 }}>정답 들여오기</h2>
      <p className="p-note">
        유형 체계 시트에서 한 장씩 CSV로 내려받아 올립니다. 정답 장이면 교재로, ‘Ⅰ 다항식’ 장이면 유형 체계로 알아서 들어갑니다. 같은 번호는 새 값으로 바뀝니다.
      </p>

      <label className="p-field">
        넣을 교재
        <select name="bookId" value={bookId} onChange={(e) => setBookId(e.target.value)}>
          <option value="">새 교재</option>
          {books.map((b) => (
            <option key={b.id} value={b.id}>{b.label}</option>
          ))}
        </select>
      </label>

      {!bookId && (
        <>
          <label className="p-field">교재 이름<input name="title" placeholder="마플시너지" /></label>
          <label className="p-field">
            과정
            <select name="subject" defaultValue={DEFAULT_COURSE}>
              {(["중", "고"] as const).map((k) => (
                <optgroup key={k} label={SCHOOL_LABEL[k]}>
                  {COURSES.filter((c) => c.school === k).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="p-field">
            층 · 자체교재만
            <select name="layer" defaultValue="">
              <option value="">시중교재</option>
              <option value="RADIX">RADIX · 기초·표준</option>
              <option value="ELICIT">ELICIT · 엑기스</option>
              <option value="OPUS">OPUS · 심화</option>
            </select>
          </label>
        </>
      )}

      <label className="p-field">
        이 파일이 담은 단원 · 선택
        <input name="part" placeholder="Ⅰ 다항식" />
      </label>
      <p className="p-note">단원마다 따로 올려도 한 권에 모입니다. 숙제를 낼 때 단원으로 번호 범위를 고를 수 있습니다.</p>

      <label className="p-field">CSV 파일<input name="file" type="file" accept=".csv,text/csv" className="p-file" /></label>
      <details>
        <summary className="p-note" style={{ cursor: "pointer" }}>파일 대신 붙여 넣기</summary>
        <textarea name="paste" rows={6} style={{ width: "100%", marginTop: 8, border: "1px solid var(--steel)", borderRadius: 0, background: "#fff", font: "12px/1.5 var(--label)", padding: 8 }} />
      </details>

      {state.message && <p className="p-alert" role="status">{state.message}</p>}
      <button className="p-btn p-btn-ember" disabled={pending}>{pending ? "넣는 중" : "들여오기"}</button>
    </form>
  );
}
