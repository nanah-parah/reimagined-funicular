import Link from "next/link";
import { notFound } from "next/navigation";
import Mast, { Num } from "../Mast";
import ConfirmButton from "../ConfirmButton";
import { examsHome, prepDetail, sheetScores, studentsFor, type ItemRow } from "@/lib/platform/schoolExamData";
import { examTitle, fmtScore, pointSum } from "@/lib/platform/schoolExam";
import { COURSES } from "@/lib/platform/courses";
import type { Me } from "@/lib/platform/session";
import { editPrepAction } from "@/app/(platform)/d/exams/actions";
import "./exams.css";

// 시험 대비 한 묶음 — 회차(기출 시험지)와 학생 × 회차 표. 칸을 누르면 OMR 입력, 이름 옆에서 누적 성적표.
export default async function PrepDesk({ me, base, id, sp }: { me: Me; base: string; id: string; sp: { all?: string } }) {
  const d = await prepDetail(id);
  if (!d) notFound();
  const [kids, home] = await Promise.all([studentsFor(me), examsHome()]);
  const itemsById = new Map<string, ItemRow>();
  for (const r of d.rounds) for (const i of r.items) itemsById.set(i.id, i);
  const scores = await sheetScores(d.sheets.map((s) => s.id), itemsById);
  const sat = new Set(d.sheets.map((s) => s.student_id));
  const all = sp.all === "1";
  const shown = kids.filter((k) => all || k.grade === d.prep.grade || sat.has(k.id));
  const inPrep = new Set(d.rounds.map((r) => r.exam.id));
  const addable = home.ready ? home.exams.filter((e) => !inPrep.has(e.id)).sort((a, b) => Number(b.grade === d.prep.grade) - Number(a.grade === d.prep.grade)) : [];
  const sheetOf = (sid: string, eid: string) => d.sheets.find((s) => s.student_id === sid && s.exam_id === eid);
  const done = d.sheets.length;

  return (
    <div className="p-desk">
      <Mast
        word="mock"
        title={d.prep.title}
        note={[d.prep.course, d.prep.scope].filter(Boolean).join(" · ") || "과정 · 범위는 아래에서"}
        aside={<><Num n={d.rounds.length} label="회차" /><Num n={sat.size} label="답안 넣은 학생" /><Num n={done} label="넣은 답안" /></>}
      />
      <main className="p-main">
        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">학생 × 회차</h2>
            <nav className="p-segs p-segs-link" aria-label="학생 범위">
              <Link href={`${base}/p/${id}`} aria-current={!all ? "page" : undefined}>{d.prep.grade}</Link>
              <Link href={`${base}/p/${id}?all=1`} aria-current={all ? "page" : undefined}>모든 학년</Link>
            </nav>
          </div>
          {d.rounds.length === 0 ? (
            <div className="p-empty"><b>회차 없음</b><span className="p-note">오른쪽에서 기출 시험지를 회차로 넣습니다.</span></div>
          ) : (
            <div className="p-scroll">
              <table className="p-table xm-grid" style={{ minWidth: 200 + d.rounds.length * 110 }}>
                <thead>
                  <tr>
                    <th scope="col">학생</th>
                    {d.rounds.map((r, i) => <th key={r.exam.id} scope="col">{i + 1}회<br /><span className="p-muted">{r.exam.short || r.exam.school} {r.exam.year}</span></th>)}
                    <th scope="col"><span className="sr-only">성적표</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.length === 0 && <tr><td colSpan={d.rounds.length + 2} className="p-muted" style={{ textAlign: "left" }}>{me.role === "teacher" ? "맡은 반에 이 학년 학생이 없습니다." : "이 학년 재원생이 없습니다."}</td></tr>}
                  {shown.map((k) => (
                    <tr key={k.id}>
                      <th scope="row">{k.name} <span className="p-muted" style={{ fontSize: 12 }}>{k.grade} {k.school}</span></th>
                      {d.rounds.map((r) => {
                        const sh = sheetOf(k.id, r.exam.id);
                        const sc = sh ? scores.get(sh.id) : undefined;
                        const href = `${base}/p/${id}/omr?e=${r.exam.id}&s=${k.id}`;
                        return (
                          <td key={r.exam.id}>
                            {sh ? (
                              <Link href={href}>{fmtScore(sc?.score ?? 0)}<small>오답 {sc?.missed ?? 0}{sc?.pending ? ` · 미등록 ${sc.pending}` : ""}</small></Link>
                            ) : (
                              <Link href={href} data-empty>입력</Link>
                            )}
                          </td>
                        );
                      })}
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {sat.has(k.id) ? <Link className="p-link-btn" href={`${base}/p/${id}/r/${k.id}`}>성적표</Link> : <span className="p-muted">·</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="p-note">칸의 숫자는 그 학교 배점으로 센 점수입니다. 성적표는 답안을 넣은 회차만 응시 순서로 모읍니다.</p>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 28 }}>
        <section className="p-stack" style={{ gap: 10 }}>
          <h2 className="p-title" style={{ fontSize: 20 }}>회차</h2>
          {d.rounds.map((r, i) => (
            <div key={r.exam.id} className="xm-row" style={{ justifyContent: "space-between", fontSize: 13, gap: 8 }}>
              <span><b className="p-mono">{i + 1}</b> <Link href={`${base}/${r.exam.id}`}>{examTitle(r.exam)}</Link> <span className="p-muted">{r.items.length}문항 · {pointSum(r.items)}점</span></span>
              <span className="xm-rounds-act">
                {i > 0 && <form action={editPrepAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="up" /><input type="hidden" name="exam" value={r.exam.id} /><button className="p-link-btn" aria-label="앞으로">↑</button></form>}
                {i < d.rounds.length - 1 && <form action={editPrepAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="down" /><input type="hidden" name="exam" value={r.exam.id} /><button className="p-link-btn" aria-label="뒤로">↓</button></form>}
                <form action={editPrepAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="remove" /><input type="hidden" name="exam" value={r.exam.id} /><ConfirmButton className="p-link-btn" message="이 회차를 대비에서 뺍니다. 넣은 답안은 성적표에서 빠집니다.">빼기</ConfirmButton></form>
              </span>
            </div>
          ))}
          <form action={editPrepAction} className="xm-row" style={{ gap: 8 }}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="op" value="add" />
            <select name="exam" className="xm-formname" style={{ flex: 1, minWidth: 0 }} defaultValue="">
              <option value="" disabled>기출 고르기</option>
              {addable.map((e) => <option key={e.id} value={e.id}>{examTitle(e)}</option>)}
            </select>
            <button className="p-btn-wood">넣기</button>
          </form>
        </section>

        <form action={editPrepAction} className="p-form" style={{ gap: 10 }}>
          <h2 className="p-h2">이름 · 범위</h2>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="meta" />
          <label className="p-field">이름<input name="title" defaultValue={d.prep.title} /></label>
          <label className="p-field">과정<select name="course" defaultValue={d.prep.course}><option value="">고르기</option>{COURSES.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
          <label className="p-field">범위<input name="scope" defaultValue={d.prep.scope} placeholder="집합 ∼ 무리함수" /></label>
          <button className="p-btn-wood" style={{ alignSelf: "flex-start" }}>저장</button>
        </form>

        {me.role !== "teacher" && (
          <form action={editPrepAction}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="op" value="delete" />
            <ConfirmButton className="p-link-btn" message="이 시험 대비와 넣은 답안을 모두 지웁니다. 기출 시험지는 남습니다.">대비 지우기</ConfirmButton>
          </form>
        )}
      </aside>
    </div>
  );
}
