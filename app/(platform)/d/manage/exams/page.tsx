import type { Metadata } from "next";
import Link from "next/link";
import Mast, { Num } from "../../../components/Mast";
import ConfirmButton from "../../../components/ConfirmButton";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { addDays, daysBetween, monthMarks, sameSchool, TERMS } from "@/lib/platform/cheer";
import { shiftMonth, weekday } from "@/lib/platform/attendance";
import ManageSide from "../ManageSide";
import { deleteExamAction, saveExamAction } from "./actions";

export const metadata: Metadata = { title: "시험기간 · parah maths" };
export const dynamic = "force-dynamic";

// 관리 › 시험기간 — 학교별 시험 날짜. 학생 학교·학년과 맞으면 '시험 N일 전부터 끝날 때까지' 고양이가 응원한다.
// 학교는 원생 정보에 적힌 학교에서 고른다(직접 적으면 '솔내고'와 '솔내고등학교'가 갈릴 수 있어서).

type Exam = { id: string; school: string; grades: string[] | null; term: string; starts: string; ends: string; lead_days: number; scope: string };
const DAYS = "일월화수목금토";
const LEADS = [0, 3, 5, 7, 10, 14];
const kstToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
const md = (d: string) => `${d.slice(5, 7)}.${d.slice(8, 10)}(${DAYS[weekday(d)]})`;

const ERR: Record<string, string> = {
  school: "학교를 골라 주세요.",
  term: "시험을 골라 주세요.",
  date: "기간을 확인해 주세요. 끝나는 날이 시작보다 앞설 수 없습니다.",
  sql: "시험기간 표가 아직 없습니다. 4_시험기간_생일.sql 을 먼저 실행해 주세요.",
  fail: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요.",
};

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string; err?: string; ok?: string }> }) {
  const me = await requireRole("director", "vice");
  const sp = await searchParams;
  const today = kstToday();
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const admin = createSupabaseAdmin();

  const [examsRes, { data: dets }, { data: people }] = await Promise.all([
    admin.from("exam_periods").select("id, school, grades, term, starts, ends, lead_days, scope").gte("ends", `${Number(today.slice(0, 4)) - 1}-01-01`).order("starts"),
    admin.from("student_details").select("student_id, school, grade"),
    admin.from("profiles").select("id, status").eq("role", "student"),
  ]);
  const noTable = !!examsRes.error;
  const exams = ((examsRes.data ?? []) as Exam[]).map((e) => ({ ...e, grades: e.grades ?? [] }));
  const active = new Set(((people ?? []) as { id: string; status: string }[]).filter((p) => p.status === "active").map((p) => p.id));
  const kids = ((dets ?? []) as { student_id: string; school: string; grade: string }[]).filter((d) => active.has(d.student_id));
  const schools = [...new Set(kids.map((k) => k.school).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
  const grades = [...new Set(kids.map((k) => k.grade).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
  const countOf = (e: Exam) => kids.filter((k) => sameSchool(k.school, e.school) && (!e.grades!.length || e.grades!.includes(k.grade))).length;
  const stateOf = (e: Exam) =>
    today > e.ends ? { t: "지남", c: "past" } : today >= e.starts ? { t: "시험 중", c: "now" } : { t: `D-${daysBetween(today, e.starts)}`, c: today >= addDays(e.starts, -e.lead_days) ? "on" : "" };
  const cheering = new Set(exams.filter((e) => today >= addDays(e.starts, -e.lead_days) && today <= e.ends).map((e) => e.school)).size;

  // 이 달에 걸친 시험(응원 시작일 포함)
  const [y, m] = month.split("-").map(Number);
  const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mFirst = `${month}-01`, mLast = `${month}-${String(nDays).padStart(2, "0")}`;
  const inMonth = exams.filter((e) => e.ends >= mFirst && addDays(e.starts, -e.lead_days) <= mLast);
  const days = Array.from({ length: nDays }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const editing = exams.find((e) => e.id === sp.e);
  const list = [...exams].sort((a, b) => (today > a.ends ? 1 : 0) - (today > b.ends ? 1 : 0) || a.starts.localeCompare(b.starts));

  return (
    <div className="p-desk">
      <Mast
        word="exams"
        title="학교별 시험기간"
        note="학생 학교와 맞으면 시험 며칠 전부터 고양이가 응원합니다"
        aside={<><Num n={exams.filter((e) => e.ends >= today).length} label="남은 시험" /><Num n={cheering} label="지금 시험 응원 중인 학교" /></>}
      />
      <ManageSide current="exams" director={me.role === "director"} />

      <main className="p-main">
        {noTable && <p className="p-alert" role="alert">{ERR.sql}</p>}

        <section className="p-stack" style={{ gap: 10 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">{m}월 한눈에</h2>
            <nav className="p-segs p-segs-link" aria-label="달 넘기기">
              <Link href={`/d/manage/exams?m=${shiftMonth(month, -1)}`}>‹ {Number(shiftMonth(month, -1).slice(5))}월</Link>
              <Link href="/d/manage/exams" aria-current={month === today.slice(0, 7) ? "page" : undefined}>이번 달</Link>
              <Link href={`/d/manage/exams?m=${shiftMonth(month, 1)}`}>{Number(shiftMonth(month, 1).slice(5))}월 ›</Link>
            </nav>
          </div>
          <div className="p-scroll">
            <div className="p-xstrip" style={{ ["--n" as string]: nDays }}>
              <div className="p-xrow p-xhead">
                <span className="p-xl">{m}월</span>
                <span className="p-xd">
                  {days.map((d) => (
                    <i key={d} data-sun={weekday(d) === 0 || undefined} data-today={d === today || undefined}><b>{Number(d.slice(8))}</b>{DAYS[weekday(d)]}</i>
                  ))}
                </span>
              </div>
              {inMonth.length === 0 && <div className="p-xrow"><span className="p-xl p-muted">이 달에는 등록한 시험이 없습니다</span><span className="p-xd" /></div>}
              {inMonth.map((e) => {
                const marks = monthMarks(month, e);
                return (
                  <div key={e.id} className="p-xrow" data-past={today > e.ends || undefined}>
                    <span className="p-xl">{e.school} <small>{e.grades!.length ? e.grades!.join("·") : "전 학년"}</small></span>
                    <span className="p-xd">
                      {days.map((d, i) => <i key={d} data-m={marks[i] || undefined} data-sun={weekday(d) === 0 || undefined} data-today={d === today || undefined} />)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="p-xkey"><span><i data-m="x" />시험 날</span><span><i data-m="l" />고양이가 시험 응원을 시작한 날부터</span><span><i data-today />오늘</span></div>
        </section>

        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">등록한 시험</h2>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">학교</th>
                  <th scope="col">학년</th>
                  <th scope="col">시험</th>
                  <th scope="col">기간</th>
                  <th scope="col">고양이 응원</th>
                  <th scope="col">범위</th>
                  <th scope="col">학생</th>
                  <th scope="col">상태</th>
                  <th scope="col"><span className="sr-only">고치기</span></th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <tr><td colSpan={9} className="p-muted">아직 등록한 시험이 없습니다. 오른쪽에서 등록합니다.</td></tr>}
                {list.map((e) => {
                  const st = stateOf(e);
                  return (
                    <tr key={e.id} className={st.c === "past" ? "p-muted" : undefined} style={e.id === sp.e ? { background: "var(--glass)" } : undefined}>
                      <th scope="row">{e.school}</th>
                      <td>{e.grades!.length ? e.grades!.join(" · ") : "전 학년"}</td>
                      <td>{e.term}</td>
                      <td className="p-mono" style={{ whiteSpace: "nowrap" }}>{md(e.starts)}{e.ends !== e.starts ? ` ~ ${md(e.ends)}` : ""}</td>
                      <td>{e.lead_days ? `${e.lead_days}일 전부터` : "시험 날만"}</td>
                      <td>{e.scope || <span className="p-muted">·</span>}</td>
                      <td className="p-mono">{countOf(e)}명</td>
                      <td><span className="p-xstate" data-c={st.c}>{st.t}</span></td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <Link className="p-link-btn" href={`/d/manage/exams?m=${e.starts.slice(0, 7)}&e=${e.id}`}>고치기</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="p-note">학생 수는 그 학교 · 학년 재원생입니다. 학교 이름이 원생 정보와 다르면 묶이지 않으니, 학교는 목록에서 고릅니다. 지난 시험은 흐리게 남겨 다음 해 일정을 잡을 때 봅니다.</p>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 24 }}>
        {sp.err && ERR[sp.err] && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{ERR[sp.err]}</p>}
        {sp.ok && <p className="p-alert" role="status">저장했습니다.</p>}
        <form key={editing?.id ?? "new"} action={saveExamAction} className="p-form" style={{ gap: 14 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title" style={{ fontSize: 20 }}>{editing ? "시험 고치기" : "시험 등록"}</h2>
            {editing && <Link className="p-link-btn" href={`/d/manage/exams?m=${month}`}>새로 등록</Link>}
          </div>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <label className="p-field">
            학교
            {schools.length ? (
              <select name="school" defaultValue={editing?.school ?? ""} required={!editing}>
                <option value="" disabled>원생 정보의 학교에서 고르기</option>
                {editing && !schools.includes(editing.school) && <option value={editing.school}>{editing.school}</option>}
                {schools.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            ) : (
              <input name="schoolNew" defaultValue={editing?.school ?? ""} placeholder="원생 정보에 학교가 아직 없습니다 · 직접 적기" required />
            )}
          </label>
          <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
            <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>학년 · 고르지 않으면 그 학교 전 학년</legend>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px" }}>
              {grades.map((g) => (
                <label key={g} className="p-check"><input type="checkbox" name="grade" value={g} defaultChecked={editing?.grades?.includes(g)} /><span>{g}</span></label>
              ))}
              {grades.length === 0 && <span className="p-muted" style={{ fontSize: 13 }}>원생 정보에 학년이 아직 없습니다</span>}
            </div>
          </fieldset>
          <label className="p-field">
            시험
            <select name="term" defaultValue={editing?.term ?? (Number(today.slice(5, 7)) >= 8 ? "2학기 기말" : "1학기 중간")}>
              {TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <div className="p-grid2">
            <label className="p-field">시작<input type="date" name="starts" defaultValue={editing?.starts ?? ""} required /></label>
            <label className="p-field">끝<input type="date" name="ends" defaultValue={editing?.ends ?? ""} /></label>
          </div>
          <label className="p-field">
            고양이 응원
            <select name="lead" defaultValue={String(editing?.lead_days ?? 7)}>
              {LEADS.map((n) => <option key={n} value={n}>{n ? `시험 ${n}일 전부터` : "시험 날만"}</option>)}
            </select>
          </label>
          <label className="p-field">범위 메모 · 선택<input name="scope" defaultValue={editing?.scope ?? ""} placeholder="예: 공통수학1 Ⅲ~Ⅳ" maxLength={120} /></label>
          <button className="p-btn p-btn-ember" style={{ height: 44 }}>{editing ? "고친 것 저장" : "등록"}</button>
        </form>
        {editing && (
          <form action={deleteExamAction}>
            <input type="hidden" name="id" value={editing.id} />
            <ConfirmButton className="p-btn p-btn-quiet" message={`${editing.school} ${editing.term} 시험기간을 지웁니다.`}>이 시험 지우기</ConfirmButton>
          </form>
        )}
      </aside>
    </div>
  );
}
