"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { saveExamAction, pdfUploadAction, pdfSetAction } from "@/app/(platform)/d/exams/actions";
import { createSupabaseBrowser } from "@/lib/supabase/browser";
import { COURSES } from "@/lib/platform/courses";
import { ANSWER_KINDS } from "@/lib/platform/grading";
import {
  DEFAULT_PREFIX,
  DEFAULT_SECTIONS,
  EXAM_KINDS,
  GRADES,
  ITEM_KINDS,
  itemsFromLayout,
  pointSum,
  readChoiceLine,
  readPointLine,
  shortSchool,
  type DraftItem,
  type ItemKind,
  type Section,
} from "@/lib/platform/schoolExam";

// 학교 기출 한 장 등록 — 시험 · OMR 구성(학교마다 다름) · 정답과 배점.
// OMR 구성을 바꾸면 문항표가 다시 그려지고, 같은 번호의 정답·배점·단원은 남는다.

type Init = {
  id?: string;
  school: string;
  short: string;
  grade: string;
  year: number;
  semester: number;
  kind: string;
  course: string;
  scope: string;
  memo: string;
  layout: Section[];
  items: DraftItem[];
  pdf?: string | null;
};
type Lists = { forms: { id: string; name: string; school: string; layout: Section[] }[]; unitsBy: Record<string, string[]>; topicBy: Record<string, string[]>; schools: { school: string; short: string }[] };


export default function ExamEditor({ init, lists, base, sheets }: { init: Init; lists: Lists; base: string; sheets: number }) {
  const router = useRouter();
  const [meta, setMeta] = useState({ school: init.school, short: init.short, grade: init.grade, year: init.year, semester: init.semester, kind: init.kind, course: init.course, scope: init.scope, memo: init.memo });
  const [layout, setLayout] = useState<Section[]>(init.layout.length ? init.layout : DEFAULT_SECTIONS);
  const [items, setItems] = useState<DraftItem[]>(init.items.length ? init.items : itemsFromLayout(init.layout.length ? init.layout : DEFAULT_SECTIONS));
  const [formName, setFormName] = useState("");
  const [saveForm, setSaveForm] = useState(false);
  const [objLine, setObjLine] = useState("");
  const [ptLine, setPtLine] = useState("");
  const [state, action, pending] = useActionState(saveExamAction, {});

  useEffect(() => {
    if (state.id && !init.id) router.replace(`${base}/${state.id}?ok=1`);
    else if (state.id) router.refresh();
  }, [state, init.id, base, router]);

  const units = lists.unitsBy[meta.course] ?? [];
  const sum = pointSum(items);
  const objItems = items.filter((i) => i.kind === "객관식");
  const unanswered = items.filter((i) => !i.answer.trim()).length;

  const relayout = (next: Section[]) => {
    setLayout(next);
    setItems((cur) => itemsFromLayout(next, cur));
  };
  const setSec = (i: number, patch: Partial<Section>) => relayout(layout.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const setItem = (no: number, patch: Partial<DraftItem>) => setItems((cur) => cur.map((it) => (it.no === no ? { ...it, ...patch } : it)));

  const applyObjLine = (line: string) => {
    setObjLine(line);
    const vals = readChoiceLine(line);
    setItems((cur) => {
      let k = 0;
      return cur.map((it) => (it.kind === "객관식" && k < vals.length ? { ...it, answer: vals[k++] } : it));
    });
  };
  const applyPtLine = (line: string) => {
    setPtLine(line);
    const vals = readPointLine(line);
    setItems((cur) => cur.map((it, k) => (k < vals.length ? { ...it, points: vals[k] } : it)));
  };

  const payload = useMemo(
    () => JSON.stringify({ id: init.id, ...meta, layout, items, saveForm: saveForm ? formName || `${meta.school} 양식` : "" }),
    [init.id, meta, layout, items, saveForm, formName],
  );

  return (
    <form action={action} className="xm-edit">
      <input type="hidden" name="payload" value={payload} />

      <section className="xm-block">
        <h2 className="p-h2">시험</h2>
        <div className="xm-meta">
          <label className="p-field xm-w2">
            학교
            <input
              list="xm-schools"
              value={meta.school}
              onChange={(e) => {
                const school = e.target.value;
                const known = lists.schools.find((x) => x.school === school);
                setMeta((m) => ({ ...m, school, short: known?.short || shortSchool(school) }));
              }}
              placeholder="문일여고"
              required
            />
            <datalist id="xm-schools">{lists.schools.map((x) => <option key={x.school} value={x.school} />)}</datalist>
          </label>
          <label className="p-field">
            줄임(성적표 문항 표기)
            <input value={meta.short} onChange={(e) => setMeta((m) => ({ ...m, short: e.target.value }))} placeholder="문일" />
          </label>
          <label className="p-field">
            학년
            <select value={meta.grade} onChange={(e) => setMeta((m) => ({ ...m, grade: e.target.value }))}>
              {GRADES.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          <label className="p-field">
            연도
            <input type="number" min={2000} max={2100} value={meta.year} onChange={(e) => setMeta((m) => ({ ...m, year: Number(e.target.value) }))} />
          </label>
          <div className="p-field xm-w2">
            학기 · 시험
            <div className="xm-two">
              <div className="p-segs">
                {[1, 2].map((n) => (
                  <label key={n}><input type="radio" checked={meta.semester === n} onChange={() => setMeta((m) => ({ ...m, semester: n }))} />{n}학기</label>
                ))}
              </div>
              <div className="p-segs">
                {EXAM_KINDS.map((k) => (
                  <label key={k}><input type="radio" checked={meta.kind === k} onChange={() => setMeta((m) => ({ ...m, kind: k }))} />{k}</label>
                ))}
              </div>
            </div>
          </div>
          <label className="p-field">
            과정
            <select value={meta.course} onChange={(e) => setMeta((m) => ({ ...m, course: e.target.value }))}>
              <option value="">고르기</option>
              {COURSES.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
          </label>
          <label className="p-field xm-w2">
            범위
            <input value={meta.scope} onChange={(e) => setMeta((m) => ({ ...m, scope: e.target.value }))} placeholder="도함수의 활용 ∼ 정적분의 활용" />
          </label>
        </div>
      </section>

      <section className="xm-block">
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h2 className="p-h2">OMR 구성 <span className="p-muted xm-sub">학교 시험지마다 다름</span></h2>
          {lists.forms.length > 0 && (
            <label className="xm-inline">
              양식 불러오기
              <select value="" onChange={(e) => { const f = lists.forms.find((x) => x.id === e.target.value); if (f) relayout(f.layout); }}>
                <option value="">고르기</option>
                {lists.forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="p-scroll">
          <table className="p-table p-table-tight xm-secs">
            <thead>
              <tr><th scope="col">종류</th><th scope="col">문항 수</th><th scope="col">선택지</th><th scope="col">번호 앞 글자</th><th scope="col">첫 번호</th><th scope="col">기본 배점</th><th scope="col"><span className="sr-only">빼기</span></th></tr>
            </thead>
            <tbody>
              {layout.map((s, i) => (
                <tr key={i}>
                  <td>
                    <select value={s.kind} onChange={(e) => { const kind = e.target.value as ItemKind; setSec(i, { kind, prefix: DEFAULT_PREFIX[kind] }); }}>
                      {ITEM_KINDS.map((k) => <option key={k}>{k}</option>)}
                    </select>
                  </td>
                  <td><input type="number" min={0} max={60} value={s.count} onChange={(e) => setSec(i, { count: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></td>
                  <td>{s.kind === "객관식" ? <select value={s.choices} onChange={(e) => setSec(i, { choices: Number(e.target.value) })}>{[4, 5].map((n) => <option key={n} value={n}>{n}지</option>)}</select> : <span className="p-muted">·</span>}</td>
                  <td><input value={s.prefix} maxLength={4} onChange={(e) => setSec(i, { prefix: e.target.value })} placeholder="없음" /></td>
                  <td><input type="number" min={1} max={99} value={s.start} onChange={(e) => setSec(i, { start: Math.max(1, Number(e.target.value) || 1) })} /></td>
                  <td><input type="number" step="0.1" min={0} value={s.points} onChange={(e) => setSec(i, { points: Number(e.target.value) || 0 })} /></td>
                  <td style={{ textAlign: "right" }}>{layout.length > 1 && <button type="button" className="p-link-btn" onClick={() => relayout(layout.filter((_, k) => k !== i))}>빼기</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="xm-row">
          <button type="button" className="p-btn-wood" onClick={() => relayout([...layout, { kind: "단답형", count: 2, choices: 5, prefix: "단", points: 4, start: 1 }])}>덩어리 더하기</button>
          <span className="p-note">번호 앞 글자를 비우면 객관식 번호에 이어 붙습니다(19, 20 …). 기본 배점은 새 문항에만 들어갑니다.</span>
        </div>
      </section>

      <section className="xm-block">
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h2 className="p-h2">정답과 배점</h2>
          <span className="xm-sum" data-off={Math.abs(sum - 100) > 0.001 || undefined}>배점 합 <b>{sum}</b>{Math.abs(sum - 100) > 0.001 ? " · 100 아님" : ""}</span>
        </div>
        <div className="xm-lines">
          <label className="p-field">
            객관식 정답 한 줄 ({objItems.length}문항)
            <input value={objLine} onChange={(e) => applyObjLine(e.target.value)} placeholder="43521 24135 … 또는 4 3 5 2 1" inputMode="numeric" />
          </label>
          <label className="p-field">
            배점 한 줄 (1번부터 차례로)
            <input value={ptLine} onChange={(e) => applyPtLine(e.target.value)} placeholder="3.8 3.8 4.2 … 6 7" inputMode="decimal" />
          </label>
        </div>
        <div className="p-scroll">
          <table className="p-table p-table-tight xm-items">
            <thead>
              <tr><th scope="col">번호</th><th scope="col">배점</th><th scope="col">정답</th><th scope="col">단원</th><th scope="col">유형(소단원)</th><th scope="col">parah 코드</th></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.no} data-kind={it.kind}>
                  <th scope="row" className="p-mono">{it.label}</th>
                  <td><input className="xm-pt" type="number" step="0.1" min={0} value={it.points} onChange={(e) => setItem(it.no, { points: Number(e.target.value) || 0 })} /></td>
                  <td>
                    {it.kind === "객관식" ? (
                      <span className="xm-bub" role="radiogroup" aria-label={`${it.label}번 정답`}>
                        {Array.from({ length: it.choices }, (_, k) => String(k + 1)).map((v) => (
                          <button key={v} type="button" role="radio" aria-checked={it.answer === v} onClick={() => setItem(it.no, { answer: it.answer === v ? "" : v })}>{v}</button>
                        ))}
                      </span>
                    ) : (
                      <span className="xm-ans">
                        <input value={it.answer} onChange={(e) => setItem(it.no, { answer: e.target.value })} placeholder="최종 답" />
                        <select value={it.answer_kind} onChange={(e) => setItem(it.no, { answer_kind: e.target.value })} aria-label="채점 방법">
                          {ANSWER_KINDS.filter((k) => k !== "객관식").map((k) => <option key={k}>{k}</option>)}
                        </select>
                      </span>
                    )}
                  </td>
                  <td>
                    <select value={it.unit} onChange={(e) => setItem(it.no, { unit: e.target.value })}>
                      <option value="">{units.length ? "고르기" : "과정 먼저"}</option>
                      {it.unit && !units.includes(it.unit) && <option>{it.unit}</option>}
                      {units.map((u, k) => <option key={u} value={u}>{String.fromCharCode(65 + k)} {u}</option>)}
                    </select>
                  </td>
                  <td>
                    <input list={`xm-t-${it.no}`} value={it.topic} onChange={(e) => setItem(it.no, { topic: e.target.value })} placeholder="두 곡선 사이의 넓이" />
                    <datalist id={`xm-t-${it.no}`}>{(lists.topicBy[it.unit] ?? []).map((t) => <option key={t} value={t} />)}</datalist>
                  </td>
                  <td><input className="xm-code" value={it.parah_code} onChange={(e) => setItem(it.no, { parah_code: e.target.value })} placeholder="선택" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="p-note">유형은 소단원 이름으로 묶습니다. 같은 이름을 쓰면 학교가 달라도 성적표에서 한 줄이 됩니다(앞서 쓴 이름이 목록에 뜹니다). parah 코드는 오답 경로 사전과 이을 때만.</p>
      </section>

      <section className="xm-block">
        <label className="p-field">
          메모
          <input value={meta.memo} onChange={(e) => setMeta((m) => ({ ...m, memo: e.target.value }))} placeholder="출처 · 특이 사항" />
        </label>
        <div className="xm-save">
          <label className="p-check"><input type="checkbox" checked={saveForm} onChange={(e) => setSaveForm(e.target.checked)} /><span>이 OMR 구성을 학교 양식으로 저장</span></label>
          {saveForm && <input className="xm-formname" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder={`${meta.school || "학교"} 양식`} />}
          <span className="xm-gap" />
          {state.error && <span className="xm-err" role="alert">{state.error}</span>}
          {state.id && !state.error && !pending && <span className="p-muted" role="status">저장됨{unanswered ? ` · 정답 빈 문항 ${unanswered}` : ""}</span>}
          <button className="p-btn p-btn-ember" disabled={pending} aria-busy={pending || undefined}>{pending ? "저장 중" : init.id ? "고친 내용 저장" : "시험지 저장"}</button>
        </div>
        {init.id && sheets > 0 && <p className="p-note">이미 넣은 답안 {sheets}장. 정답을 고치면 그 답안도 다시 채점합니다(선생님이 바꾼 판정은 그대로).</p>}
      </section>

      {init.id ? <PdfBox examId={init.id} has={!!init.pdf} /> : <p className="p-note">원본 시험지 PDF 는 저장한 뒤에 올립니다.</p>}
    </form>
  );
}

function PdfBox({ examId, has }: { examId: string; has: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const up = async (file: File) => {
    setBusy(true);
    setMsg("올리는 중");
    const r = await pdfUploadAction(examId, file.name);
    if (!r.path || !r.token) { setMsg(r.error ?? "올리지 못했습니다"); setBusy(false); return; }
    const { error } = await createSupabaseBrowser().storage.from("school-exams").uploadToSignedUrl(r.path, r.token, file, { contentType: file.type || "application/pdf" });
    if (error) { setMsg("올리지 못했습니다"); setBusy(false); return; }
    await pdfSetAction(examId, r.path);
    setMsg("올림");
    setBusy(false);
    router.refresh();
  };
  return (
    <section className="xm-block xm-pdf">
      <h2 className="p-h2">원본 시험지 <span className="p-muted xm-sub">선생님만 · 비공개 보관</span></h2>
      <div className="xm-row">
        <input className="p-file" type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) up(f); }} />
        <span className="p-muted" role="status">{msg || (has ? "올린 파일 있음 · 새로 올리면 바뀜" : "아직 없음")}</span>
      </div>
    </section>
  );
}
