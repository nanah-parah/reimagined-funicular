import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Mast, { Num } from "../Mast";
import ConfirmButton from "../ConfirmButton";
import PrintButton from "../worksheet/PrintButton";
import ExamEditor from "./ExamEditor";
import OmrEntry from "./OmrEntry";
import ReportSheet from "./ReportSheet";
import { editorLists, examForEdit, prepDetail, reportFor, scopeOf, sheetFor, studentsFor } from "@/lib/platform/schoolExamData";
import { buildReport, examTitle, itemsFromLayout, DEFAULT_SECTIONS } from "@/lib/platform/schoolExam";
import { SAMPLE, SAMPLE_UNIT_ORDER, sampleRounds } from "@/lib/platform/schoolExamSample";
import type { Me } from "@/lib/platform/session";
import { deleteExamAction, deleteSheetAction } from "@/app/(platform)/d/exams/actions";
import "./exams.css";

// 기출 화면들 — 원장(/d/exams)과 선생님(/t/exams)이 같은 화면을 쓴다. base 만 다르다.

export async function ExamEditPage({ base, id, ok }: { base: string; id?: string; ok?: boolean }) {
  const lists = await editorLists();
  const found = id ? await examForEdit(id) : null;
  if (id && !found) notFound();
  const year = Number(new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()).slice(0, 4));
  const init = found
    ? {
        id: found.exam.id,
        school: found.exam.school,
        short: found.exam.short,
        grade: found.exam.grade,
        year: found.exam.year,
        semester: found.exam.semester,
        kind: found.exam.kind,
        course: found.exam.course,
        scope: found.exam.scope,
        memo: found.exam.memo,
        layout: found.exam.layout,
        pdf: found.exam.pdf_path,
        items: found.items.map((i) => ({ no: i.no, kind: i.kind as "객관식", label: i.label, choices: i.choices, points: i.points, answer_kind: i.answer_kind, answer: i.answer, unit: i.unit, topic: i.topic, parah_code: i.parah_code })),
      }
    : { school: "", short: "", grade: "고1", year: year - 1, semester: 2, kind: "기말", course: "", scope: "", memo: "", layout: DEFAULT_SECTIONS, items: itemsFromLayout(DEFAULT_SECTIONS) };
  return (
    <div className="p-desk">
      <Mast word="papers" title={found ? examTitle(found.exam) : "기출 등록"} note={found ? "시험 · OMR 구성 · 정답과 배점" : "학교 · 학년 · 시험, 그 학교의 OMR 구성, 정답과 배점"} aside={found ? <Num n={found.sheets} label="넣은 답안" /> : undefined} />
      <main className="p-main" style={{ maxWidth: 1180 }}>
        <nav className="xm-row" style={{ fontSize: 13 }}>
          <Link className="p-link-btn" href={base}>‹ 학교 기출</Link>
          {found?.exam.pdf_path && <Link className="p-link-btn" href={`${base}/${found.exam.id}/pdf`} target="_blank">원본 열기</Link>}
          {ok && <span className="p-muted" role="status">저장했습니다</span>}
        </nav>
        <ExamEditor init={init} lists={lists} base={base} sheets={found?.sheets ?? 0} />
        {found && (
          <form action={deleteExamAction}>
            <input type="hidden" name="id" value={found.exam.id} />
            <ConfirmButton className="p-link-btn" message={`이 기출과 넣은 답안 ${found.sheets}장을 모두 지웁니다.`}>이 기출 지우기</ConfirmButton>
          </form>
        )}
      </main>
    </div>
  );
}

export async function OmrPage({ me, base, prepId, sp }: { me: Me; base: string; prepId: string; sp: { e?: string; s?: string } }) {
  const d = await prepDetail(prepId);
  if (!d) notFound();
  const round = d.rounds.find((r) => r.exam.id === sp.e) ?? d.rounds[0];
  if (!round) redirect(`${base}/p/${prepId}`);
  const kids = (await studentsFor(me)).filter((k) => k.grade === d.prep.grade || d.sheets.some((s) => s.student_id === k.id) || k.id === sp.s);
  const kid = kids.find((k) => k.id === sp.s) ?? kids[0];
  const scope = await scopeOf(me);
  if (!kid || (scope && !scope.has(kid.id))) {
    return (
      <div className="p-desk">
        <Mast word="omr" title="OMR 입력" note={d.prep.title} />
        <main className="p-main"><div className="p-empty"><b>학생 없음</b><span className="p-note">{me.role === "teacher" ? "맡은 반 학생만 넣을 수 있습니다." : "이 학년 재원생이 없습니다."}</span><Link className="p-link-btn" href={`${base}/p/${prepId}`}>‹ 대비로</Link></div></main>
      </div>
    );
  }
  const sheet = await sheetFor(prepId, round.exam.id, kid.id);
  const marks = Object.fromEntries((sheet?.marks ?? []).map((m) => [m.item_id, { submitted: m.submitted, verdict: m.verdict, overridden: m.overridden }]));
  const doneIn = new Set(d.sheets.filter((s) => s.exam_id === round.exam.id).map((s) => s.student_id));
  const ix = kids.findIndex((k) => k.id === kid.id);
  const nextKid = kids.slice(ix + 1).find((k) => !doneIn.has(k.id)) ?? kids[ix + 1];
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const href = (e: string, s: string) => `${base}/p/${prepId}/omr?e=${e}&s=${s}`;
  return (
    <div className="p-desk">
      <Mast
        word="omr"
        title={`${kid.name} · ${examTitle(round.exam)}`}
        note={`${d.prep.title} · ${round.items.length}문항`}
        aside={<Num n={doneIn.size} of={kids.length} label="이 회차 넣은 학생" />}
      />
      <main className="p-main" style={{ gap: 24 }}>
        <nav className="xm-row" style={{ fontSize: 13 }}>
          <Link className="p-link-btn" href={`${base}/p/${prepId}`}>‹ {d.prep.title}</Link>
          <nav className="p-segs p-segs-link" aria-label="회차">
            {d.rounds.map((r, i) => <Link key={r.exam.id} href={href(r.exam.id, kid.id)} aria-current={r.exam.id === round.exam.id ? "page" : undefined}>{i + 1}회 {r.exam.short || r.exam.school}</Link>)}
          </nav>
        </nav>
        <div className="xm-who" aria-label="학생">
          {kids.map((k) => <Link key={k.id} href={href(round.exam.id, k.id)} aria-current={k.id === kid.id ? "page" : undefined} data-done={doneIn.has(k.id) || undefined}>{k.name}</Link>)}
        </div>
        {round.items.length === 0 ? (
          <div className="p-empty"><b>OMR 구성 전</b><span className="p-note">이 기출의 문항을 먼저 등록합니다.</span><Link className="p-link-btn" href={`${base}/${round.exam.id}`}>기출 고치기</Link></div>
        ) : (
          <OmrEntry
            key={`${round.exam.id}:${kid.id}:${sheet ? "s" : "n"}`}
            prepId={prepId}
            examId={round.exam.id}
            studentId={kid.id}
            items={round.items.map((i) => ({ id: i.id, no: i.no, kind: i.kind, label: i.label, choices: i.choices, points: i.points }))}
            marks={marks}
            takenOn={sheet?.taken_on ?? today}
            nextHref={nextKid ? href(round.exam.id, nextKid.id) : null}
          />
        )}
        {sheet && (
          <form action={deleteSheetAction}>
            <input type="hidden" name="prep" value={prepId} />
            <input type="hidden" name="exam" value={round.exam.id} />
            <input type="hidden" name="student" value={kid.id} />
            <ConfirmButton className="p-link-btn" message={`${kid.name} 학생의 이 회차 답안을 지웁니다.`}>이 답안 지우기</ConfirmButton>
          </form>
        )}
      </main>
    </div>
  );
}

export async function ReportPage({ me, base, prepId, studentId }: { me: Me; base: string; prepId: string; studentId: string }) {
  const scope = await scopeOf(me);
  if (scope && !scope.has(studentId)) redirect(`${base}/p/${prepId}`);
  const [r, kids] = await Promise.all([reportFor(prepId, studentId), studentsFor(me)]);
  if (!r) notFound();
  const kid = kids.find((k) => k.id === studentId);
  if (!kid) notFound();
  const pending = r.report.pending;
  return (
    <div className="xr-wrap">
      <div className="xr-tools">
        <Link className="p-link-btn" href={`${base}/p/${prepId}`}>‹ {r.prep.title}</Link>
        <span className="xm-gap" />
        {pending > 0 && <span className="xm-err">정답 미등록 {pending}문항 · 점수와 오답에서 빠짐</span>}
        <PrintButton />
      </div>
      <ReportSheet head={{ student: kid.name, grade: kid.grade || r.prep.grade, course: r.prep.course, scope: r.prep.scope, title: r.prep.title }} rep={r.report} causes={r.causes} />
    </div>
  );
}

export function SamplePage({ base }: { base: string }) {
  const rep = buildReport(sampleRounds(), SAMPLE_UNIT_ORDER);
  return (
    <div className="xr-wrap">
      <div className="xr-tools">
        <Link className="p-link-btn" href={base}>‹ 학교 기출</Link>
        <span className="p-note">견본 · 학교와 학생 이름은 지어낸 것, 답은 가짜 시험 한 벌</span>
        <span className="xm-gap" />
        <PrintButton />
      </div>
      <ReportSheet head={{ student: SAMPLE.student, grade: SAMPLE.grade, course: SAMPLE.course, scope: SAMPLE.scope, title: SAMPLE.title }} rep={rep} />
    </div>
  );
}
