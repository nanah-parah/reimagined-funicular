import Link from "next/link";
import Mast, { Num } from "../Mast";
import { InfoTip } from "../InfoTip";
import { examsHome, editorLists } from "@/lib/platform/schoolExamData";
import { examTitle, EXAM_KINDS, GRADES, pointSum, prepTitle } from "@/lib/platform/schoolExam";
import { COURSES } from "@/lib/platform/courses";
import type { Me } from "@/lib/platform/session";
import { deleteFormAction, savePrepAction } from "@/app/(platform)/d/exams/actions";
import "./exams.css";

// 기출 첫 화면 — 시험 대비(누적 성적표 한 장의 범위)와 학교 기출 시험지. 학생에게는 보이지 않는다.
const ERR: Record<string, string> = {
  prep: "학년·학기·시험 확인",
  sql: "학교 기출 표가 아직 없습니다. 9_학교기출_OMR_성적표.sql 먼저 실행.",
  fail: "저장하지 못했습니다. 잠시 뒤 다시.",
};

export default async function ExamsHome({ me, base, sp }: { me: Me; base: string; sp: { g?: string; err?: string } }) {
  const home = await examsHome();
  if (!home.ready) {
    return (
      <div className="p-desk">
        <Mast word="papers" title="학교 기출" note="원장·부원장·선생님만" />
        <main className="p-main">
          <div className="p-empty">
            <b>학교 기출 표 준비 전</b>
            <span className="p-note">Supabase SQL Editor 에서 9_학교기출_OMR_성적표.sql 을 한 번 실행하면 이 화면이 열립니다.</span>
            <Link className="p-link-btn" href={`${base}/sample`}>견본 성적표 보기</Link>
          </div>
        </main>
      </div>
    );
  }
  const lists = await editorLists();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const sem = month >= 8 || month <= 1 ? 2 : 1;
  const kind = (month >= 3 && month <= 5) || (month >= 8 && month <= 10) ? "중간" : "기말";
  const g = (GRADES as readonly string[]).includes(sp.g ?? "") ? sp.g! : "";
  const exams = home.exams.filter((e) => !g || e.grade === g);
  const gradesHave = GRADES.filter((x) => home.exams.some((e) => e.grade === x));

  return (
    <div className="p-desk">
      <Mast
        word="papers"
        title="학교 기출"
        note={<>모의고사 · OMR 입력 · 누적 성적표 <InfoTip label="학교 기출" title="학교 기출" lines={["기출 시험지를 학교·학년·학기·시험·연도로 등록합니다.", "시험 대비를 만들고 회차(기출 시험지)를 넣습니다.", "모의고사를 본 학생의 OMR 답을 넣으면 누적 성적표가 만들어집니다.", "학생 화면에는 나오지 않습니다."]} /></>}
        aside={<><Num n={home.exams.length} label="등록한 기출" /><Num n={home.preps.length} label="시험 대비" /></>}
      />

      <main className="p-main">
        {sp.err && ERR[sp.err] && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{ERR[sp.err]}</p>}

        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">시험 대비</h2>
            <Link className="p-link-btn" href={`${base}/sample`}>견본 성적표</Link>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 640 }}>
              <thead><tr><th scope="col">대비</th><th scope="col">과정 · 범위</th><th scope="col">회차</th><th scope="col">답안 넣은 학생</th><th scope="col"><span className="sr-only">열기</span></th></tr></thead>
              <tbody>
                {home.preps.length === 0 && <tr><td colSpan={5} className="p-muted">아직 만든 시험 대비가 없습니다. 오른쪽에서 만듭니다.</td></tr>}
                {home.preps.map((p) => (
                  <tr key={p.id}>
                    <th scope="row"><Link href={`${base}/p/${p.id}`}><b>{p.title}</b></Link> <span className="p-muted">{p.year}</span></th>
                    <td>{[p.course, p.scope].filter(Boolean).join(" · ") || <span className="p-muted">·</span>}</td>
                    <td className="p-mono">{home.roundsOf(p.id)}회</td>
                    <td className="p-mono">{home.studentsOf(p.id)}명</td>
                    <td style={{ textAlign: "right" }}><Link className="p-link-btn" href={`${base}/p/${p.id}`}>열기</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">기출 시험지</h2>
            <div className="xm-row">
              {gradesHave.length > 1 && (
                <nav className="p-segs p-segs-link" aria-label="학년">
                  <Link href={base} aria-current={!g ? "page" : undefined}>전체</Link>
                  {gradesHave.map((x) => <Link key={x} href={`${base}?g=${x}`} aria-current={g === x ? "page" : undefined}>{x}</Link>)}
                </nav>
              )}
              <Link className="p-btn-wood" href={`${base}/new`} style={{ display: "inline-flex", alignItems: "center" }}>기출 등록</Link>
            </div>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 760 }}>
              <thead><tr><th scope="col">시험</th><th scope="col">과정</th><th scope="col">OMR</th><th scope="col">배점 합</th><th scope="col">원본</th><th scope="col"><span className="sr-only">고치기</span></th></tr></thead>
              <tbody>
                {exams.length === 0 && <tr><td colSpan={6} className="p-muted">아직 등록한 기출이 없습니다. 기출 등록에서 학교·학년·시험과 OMR 구성을 정합니다.</td></tr>}
                {exams.map((e) => {
                  const c = home.counts.get(e.id);
                  return (
                    <tr key={e.id}>
                      <th scope="row"><Link href={`${base}/${e.id}`}>{examTitle(e)}</Link></th>
                      <td>{e.course || <span className="p-muted">·</span>}</td>
                      <td className="xm-kinds">{c ? `객관식 ${c.obj} · 서답형 ${c.ans}` : "구성 전"}</td>
                      <td className="p-mono" style={c && Math.abs(c.pts - 100) > 0.01 ? { color: "var(--ember)" } : undefined}>{c ? Math.round(c.pts * 100) / 100 : "·"}</td>
                      <td>{e.pdf_path ? <Link className="p-link-btn" href={`${base}/${e.id}/pdf`} target="_blank">열기</Link> : <span className="p-muted">·</span>}</td>
                      <td style={{ textAlign: "right" }}><Link className="p-link-btn" href={`${base}/${e.id}`}>고치기</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="p-note">원본 시험지는 비공개 보관함에 두고, 선생님 화면에서만 잠깐 열리는 주소로 엽니다. 학원 안 수업 자료로만 씁니다.</p>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 28 }}>
        <form action={savePrepAction} className="p-form" style={{ gap: 12 }}>
          <h2 className="p-title" style={{ fontSize: 20 }}>시험 대비 만들기</h2>
          <div className="p-grid2">
            <label className="p-field">학년<select name="grade" defaultValue="고1">{GRADES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="p-field">연도<input type="number" name="year" defaultValue={year} /></label>
            <label className="p-field">학기<select name="semester" defaultValue={sem}><option value={1}>1학기</option><option value={2}>2학기</option></select></label>
            <label className="p-field">시험<select name="kind" defaultValue={kind}>{EXAM_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          </div>
          <label className="p-field">과정<select name="course" defaultValue=""><option value="">고르기</option>{COURSES.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
          <label className="p-field">범위(성적표 이름 줄)<input name="scope" placeholder="도함수의 활용 ∼ 정적분의 활용" /></label>
          <label className="p-field">이름<input name="title" placeholder={prepTitle("고1", sem, kind)} /></label>
          <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
            <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>회차로 넣을 기출 · 고른 순서는 목록 순서, 대비 화면에서 바꿈</legend>
            <div className="xm-pick">
              {home.exams.length === 0 && <span className="p-muted" style={{ fontSize: 13 }}>등록한 기출이 없습니다. 나중에 대비 화면에서도 넣습니다.</span>}
              {home.exams.map((e) => (
                <label key={e.id} className="p-check"><input type="checkbox" name="exam" value={e.id} /><span>{examTitle(e)} <small>{e.course}</small></span></label>
              ))}
            </div>
          </fieldset>
          <button className="p-btn p-btn-ember">대비 만들기</button>
        </form>

        {lists.forms.length > 0 && (
          <section className="p-stack" style={{ gap: 8 }}>
            <h2 className="p-h2">저장한 OMR 양식</h2>
            {lists.forms.map((f) => (
              <form key={f.id} action={deleteFormAction} className="xm-row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                <input type="hidden" name="id" value={f.id} />
                <span>{f.name} <span className="p-muted">{f.layout.map((s) => `${s.kind} ${s.count}`).join(" · ")} · {pointSum(f.layout.map((s) => ({ points: s.points * s.count })))}점</span></span>
                <button className="p-link-btn">지우기</button>
              </form>
            ))}
          </section>
        )}

        {me.role !== "teacher" && (
          <p className="p-note">
            성적표의 단원 A, B, C… 는 <Link href={`${base}/units`} className="p-link-btn" style={{ fontSize: 12, textDecoration: "underline" }}>단원 묶음</Link>의 순서로 붙습니다.
          </p>
        )}
      </aside>
    </div>
  );
}
