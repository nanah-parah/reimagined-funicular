import Link from "next/link";
import type { Me } from "@/lib/platform/session";
import { hubTree, studentHub, type HubAssignment, type HubIssue, type TreeClass } from "@/lib/platform/studentHub";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { cancelIssueAction, deleteHomeworkAction, homeworkAction, issueBookAction, reissueAction } from "../d/students/actions";
import ConfirmButton from "./ConfirmButton";
import StudentMark from "./StudentMark";
import { smsState } from "@/lib/platform/attendanceSms";
import { kstTime, parseSchedule, stateOf, type Mark } from "@/lib/platform/attendance";
import ClassHomework from "./ClassHomework";
import ShelfDialog from "./ShelfDialog";
import BookPages, { type BpPage } from "./BookPages";
import { verdictsByRound } from "@/lib/platform/hub";
import { studentsNow } from "@/lib/platform/board";
import { TABS, tabOf, laneStats, dayLines, activeDays, lastSeqByIssue, issueKey, shiftDay, LANE_LABEL, type Lane } from "@/lib/platform/hub";
import { kstDay } from "@/lib/platform/ledger";
import { typeMarks, splitCode } from "@/lib/platform/record";
import { FORMS, type Form } from "@/lib/platform/worksheet";
import Mast, { Num } from "./Mast";
import { SpineChip } from "./SpineChip";
import MistakeMap from "./MistakeMap";
import { Stair } from "./MyClasses";
import { unitRuns, volumeOf, type UnitRun } from "@/lib/platform/books";
import { allRowsOr } from "@/lib/platform/allRows";
import { courseOrder } from "@/lib/platform/courses";
import { dotDay, enrolledDay } from "@/lib/platform/enrolled";

// Students — 매쓰플랫 「수업」의 순서 그대로: 왼쪽 반 나무에서 [전체] 또는 학생 → 위쪽 탭 여섯.
// 탭: 학습내역 · 오늘의 학습 · 유형분석 · 실수 지도 · 학습지 · 교재 · 보고서. 모양은 parah.

type SP = { term?: string; s?: string; c?: string; tab?: string; day?: string; src?: string; book?: string; add?: string; edit?: string; ok?: string; err?: string; n?: string; hf?: string; ht?: string; hu?: string };

const md = (d: string) => `${Number(d.slice(5, 7))}.${d.slice(8, 10)}`;
const STEP = ["숫자", "경계", "뒤집기", "결합"];

function Bar({ done, total }: { done: number; total: number }) {
  const w = total ? Math.round((done / total) * 100) : 0;
  return (
    <span className="p-meter" aria-label={`${done} / ${total}`}>
      <i style={{ width: `${w}%` }} />
    </span>
  );
}

function Tree({ tree, base, s, c }: { tree: TreeClass[]; base: string; s?: string; c?: string }) {
  return (
    <nav className="p-side p-tree" aria-label="반과 학생">
      {tree.length === 0 && <p className="p-note">맡은 반이 없습니다.</p>}
      {tree.map((k) => (
        <div key={k.id} className="p-tree-k">
          <div className="p-tree-h">
            <b>{k.name}</b>
            <span>{k.students.length}</span>
          </div>
          {k.id !== "none" && (
            <Link href={`${base}/students?c=${k.id}`} aria-current={!s && c === k.id ? "true" : undefined} className="p-tree-all">
              전체<span>반 한눈에</span>
            </Link>
          )}
          {k.students.map((x) => (
            <Link key={x.id} href={`${base}/students?s=${x.id}`} aria-current={s === x.id ? "true" : undefined}>
              {x.name}
              <span>{x.school}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Tabs({ base, s, tab }: { base: string; s: string; tab: string }) {
  return (
    <nav className="p-tabsbar" aria-label="학생 탭">
      {TABS.map((t) => (
        <Link key={t.key} href={`${base}/students?s=${s}&tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

async function ClassRoster({ k, base, books }: { k: TreeClass; base: string; books: { id: string; label: string; course: string }[] | null }) {
  // 반 전체를 한 번에 — 학생마다 따로 묻지 않는다
  const nows = await studentsNow(k.students.map((x) => ({ id: x.id, classId: k.id === "none" ? null : k.id })));
  const rows = k.students.map((x) => ({ x, now: nows.get(x.id)! }));
  // 오늘 출결 — 이름 옆에서 바로 등원 → 하원(매쓰플랫 학생 리스트의 출결 버튼). 출결 표가 없으면 칸을 숨긴다.
  const today = kstDay(new Date().toISOString());
  const att = await createSupabaseAdmin().from("attendance").select("student_id, in_at, out_at, absent, memo").eq("day", today).in("student_id", k.students.map((x) => x.id));
  const attOf = att.error ? null : new Map(((att.data ?? []) as (Mark & { student_id: string })[]).map((r) => [r.student_id, r]));
  const start = parseSchedule(k.schedule).time;
  const back = `${base}/students?c=${k.id}`;
  const smsOn = attOf ? (await smsState().catch(() => null))?.on === true : false;
  return (
    <section className="p-stack" style={{ gap: 14 }}>
      <div className="p-section-head">
        <h2 className="p-title">{k.name} 전체</h2>
        <span className="p-note">{k.schedule ? `${k.schedule} · ` : ""}이름을 누르면 그 학생의 탭이 열립니다</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-empty"><span>아직 학생이 없습니다</span><span className="p-note">Admin → 반에서 학생을 넣습니다.</span></div>
      ) : (
        <div className="p-scroll">
          <table className="p-table" style={{ minWidth: 760 }}>
            <thead>
              <tr><th>이름</th>{attOf ? <th>출결</th> : null}<th>진도</th><th>최근 과제</th><th style={{ width: 160 }}>진행</th><th>선생님 확인</th><th style={{ width: 200 }}>오답 다시 풀기</th></tr>
            </thead>
            <tbody>
              {rows.map(({ x, now }) => (
                <tr key={x.id}>
                  <th scope="row"><Link href={`${base}/students?s=${x.id}`}><b>{x.name}</b></Link> <span className="p-muted" style={{ fontSize: 12 }}>{x.school}</span></th>
                  {attOf ? <td><AttCell student={x.id} name={x.name} m={attOf.get(x.id)} day={today} back={back} start={start} sms={smsOn} /></td> : null}
                  <td>{now.unit || <span className="p-muted">·</span>}</td>
                  <td>{now.task?.title ?? <span className="p-muted">없음</span>}</td>
                  <td>{now.task ? <span className="p-meter-row"><Bar done={now.task.done} total={now.task.total} /><em>{now.task.done}/{now.task.total}</em></span> : null}</td>
                  <td>{now.pending ? <b style={{ color: "var(--wood)" }}>{now.pending}</b> : <span className="p-muted">0</span>}</td>
                  <td>{now.ladder ? <Stair ladder={now.ladder} /> : <span className="p-muted">놓친 문항 없음</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {books && rows.length > 0 && k.id !== "none" && <ClassHomework classId={k.id} className={k.name} books={books} />}
    </section>
  );
}

// 이름 옆 출결 한 칸 — 미처리면 등원, 등원이면 시각과 하원
function AttCell({ student, name, m, day, back, start, sms }: { student: string; name: string; m: Mark | undefined; day: string; back: string; start: string | null; sms: boolean }) {
  const state = stateOf(m);
  if (state === "absent") return <span className="p-att-state" data-state="absent">결석</span>;
  if (state === "out") return <span className="p-mono p-muted" style={{ fontSize: 12.5 }}>{kstTime(m!.in_at)}~{kstTime(m!.out_at)}</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      {state === "in" ? <span className="p-mono" style={{ fontSize: 12.5 }}>{kstTime(m!.in_at)}</span> : null}
      <StudentMark student={student} name={name} act={state === "in" ? "out" : "in"} day={day} isToday start={start} back={back} sms={sms} />
    </span>
  );
}

function History({ hub, base, s, day }: { hub: Awaited<ReturnType<typeof studentHub>>; base: string; s: string; day?: string }) {
  const days = activeDays(hub.attempts);
  const today = kstDay(new Date().toISOString());
  const cur = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : days[0] ?? today;
  const month = cur.slice(0, 7);
  const lanes = laneStats(hub.attempts.filter((r) => kstDay(r.created_at).startsWith(month)), hub.sheetItems);
  const lines = dayLines(hub.attempts, cur, hub.sheetOf);
  const hw = hub.assignments.filter((a) => a.due_on === cur || kstDay(a.created_at) === cur);
  return (
    <div className="p-stack" style={{ gap: 28 }}>
      <div className="p-lanes">
        {(Object.keys(lanes) as Lane[]).map((k) => (
          <div key={k}>
            <span>{LANE_LABEL[k]} · {Number(month.slice(5))}월</span>
            <b>{lanes[k].items}<small>문항</small></b>
            <em>정답률 {lanes[k].items ? `${lanes[k].rate}%` : "·"}</em>
          </div>
        ))}
      </div>
      <div className="p-daynav">
        <Link href={`${base}/students?s=${s}&tab=history&day=${shiftDay(cur, -1)}`} aria-label="전날">←</Link>
        <b>{md(cur)}</b>
        <Link href={`${base}/students?s=${s}&tab=history&day=${shiftDay(cur, 1)}`} aria-label="다음 날">→</Link>
        <span className="p-daynav-days">
          {days.slice(0, 8).map((d) => (
            <Link key={d} href={`${base}/students?s=${s}&tab=history&day=${d}`} aria-current={d === cur ? "true" : undefined}>{md(d)}</Link>
          ))}
        </span>
      </div>
      <div className="p-board" style={{ gridTemplateColumns: "minmax(0, 1fr) 320px" }}>
        <section className="p-stack" style={{ gap: 10 }}>
          <h3 className="p-kicker">진도 · 그날 놓은 답</h3>
          {lines.length === 0 ? (
            <p className="p-note" style={{ padding: "12px 0" }}>이날은 놓은 답이 없습니다.</p>
          ) : (
            <table className="p-table">
              <thead><tr><th>교재 · 학습지</th><th>번호</th><th>문항</th><th>맞힘</th><th>확인 대기</th></tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.label}>
                    <th scope="row">{l.label}</th>
                    <td className="p-mono">{l.from === l.to ? l.from : `${l.from}~${l.to}`}</td>
                    <td className="p-mono">{l.items}</td>
                    <td className="p-mono">{l.right}</td>
                    <td className="p-mono">{l.pending || <span className="p-muted">0</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="p-stack" style={{ gap: 10 }}>
          <h3 className="p-kicker">숙제 · 이날 내거나 마감</h3>
          {hw.length === 0 ? <p className="p-note" style={{ padding: "12px 0" }}>이날 걸린 숙제가 없습니다.</p> : (
            <div className="p-go">
              {hw.map((a) => <span key={a.id} className="p-hw"><span>{titleOf(a)}</span><em>{a.done}/{a.total}</em></span>)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const titleOf = (a: HubAssignment) =>
  a.worksheet ? `학습지 ${String(a.worksheet.no).padStart(2, "0")}${a.worksheet.category ? ` · ${a.worksheet.category.replace(/^공통수학1 · /, "")}` : ""}` : `${a.textbook?.title ?? ""}${a.round > 1 ? ` ${a.round}회독` : ""} · ${a.title || (a.seq_from ? `${a.seq_from}~${a.seq_to}` : "번호 범위")}`;

function Today({ hub }: { hub: Awaited<ReturnType<typeof studentHub>> }) {
  const open = hub.assignments.filter((a) => a.total === 0 || a.done < a.total).sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"));
  const done = hub.assignments.filter((a) => a.total > 0 && a.done >= a.total).slice(0, 5);
  const today = kstDay(new Date().toISOString());
  return (
    <div className="p-stack" style={{ gap: 28 }}>
      <section className="p-stack" style={{ gap: 10 }}>
        <h3 className="p-kicker">학생 앱 「오늘」에 놓인 것 · {open.length}</h3>
        {open.length === 0 ? <p className="p-note" style={{ padding: "12px 0" }}>남은 과제가 없습니다.</p> : (
          <table className="p-table">
            <thead><tr><th>종류</th><th>과제</th><th style={{ width: 220 }}>진행</th><th>정답률</th><th>마감</th></tr></thead>
            <tbody>
              {open.map((a, i) => (
                <tr key={a.id} className={i === 0 ? "p-row-now" : undefined}>
                  <td>{a.worksheet ? "학습지" : "교재"}</td>
                  <th scope="row"><SpineChip title={a.textbook?.title} sheet={!!a.worksheet} />{titleOf(a)}</th>
                  <td><span className="p-meter-row"><Bar done={a.done} total={a.total} /><em>{a.done}/{a.total}</em></span></td>
                  <td className="p-mono">{a.rate === null ? "·" : `${a.rate}%`}</td>
                  <td className="p-mono" style={a.due_on === today ? { color: "var(--wood)", fontWeight: 700 } : undefined}>{a.due_on ? (a.due_on === today ? "오늘" : md(a.due_on)) : "·"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {done.length > 0 && (
        <section className="p-stack" style={{ gap: 10 }}>
          <h3 className="p-kicker">다 놓은 것</h3>
          <table className="p-table p-table-tight">
            <tbody>
              {done.map((a) => (
                <tr key={a.id}><th scope="row">{titleOf(a)}</th><td className="p-mono">{a.done}/{a.total}</td><td className="p-mono">{a.rate === null ? "·" : `${a.rate}%`}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Types({ hub }: { hub: Awaited<ReturnType<typeof studentHub>> }) {
  const marks = typeMarks(hub.attempts.map((r) => ({ item_id: r.item_id, code: r.code, verdict: r.verdict })));
  const units = [...new Set(hub.types.map((t) => splitCode(t.code).unit))];
  if (units.length === 0) return <div className="p-empty"><span>아직 놓은 답이 없습니다</span><span className="p-note">첫 답을 놓으면 유형 지도가 그려집니다.</span></div>;
  return (
    <div className="p-stack" style={{ gap: 32 }}>
      <p className="p-tlegend"><span data-mark="solid" />맞힌 유형<span data-mark="climbing" />두 번 놓쳐 오답 계단을 오르는 유형<span data-mark="none" />아직 풀지 않은 유형</p>
      {units.map((u) => {
        const list = hub.types.filter((t) => t.code.startsWith(`${u}-`));
        return (
          <section key={u} className="p-stack" style={{ gap: 10 }}>
            <div className="p-section-head">
              <h3 className="p-h2">{(list[0]?.unit ?? "").replace(/^\d+\s*/, "") || u}</h3>
              <span className="p-note p-mono">{u} · {list.length}유형</span>
            </div>
            <div className="p-tmap">
              {list.map((t) => (
                <div key={t.code} data-mark={marks.get(t.code) ?? "none"}>
                  <b>{splitCode(t.code).mark}</b>
                  <span>{t.name}</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// 오답학습지 만들기로 — 학생 한 명, 출처 하나(w: 학습지 · a: 교재 숙제 · i: 교재 한 회차)
const wrongHref = (base: string, s: string, src: string, form = "basic") =>
  `${base}/worksheets?wrong=${src}&to=s:${s}&form=${form === "rebuild" ? "basic" : form}&mf=${form === "rebuild" ? "basic" : form}`;

function Sheets({ hub, base, s, ok, n }: { hub: Awaited<ReturnType<typeof studentHub>>; base: string; s: string; ok?: string; n?: string }) {
  const list = hub.assignments.filter((a) => a.worksheet);
  const flash = ok === "wrongsheet" ? <p className="p-flash">오답학습지{n ? ` ${n}문항` : ""}을 만들어 출제했습니다. 맨 위 줄입니다.</p> : null;
  if (list.length === 0) return <div className="p-empty"><span>아직 받은 학습지가 없습니다</span><span className="p-note">학습지 만들기에서 이 학생을 출제 대상으로 고르면 이 자리에 놓입니다.</span></div>;
  return (
    <>
    {flash}
    <table className="p-table">
      <thead><tr><th>학습지</th><th>폼</th><th>범위</th><th>낸 날</th><th style={{ width: 200 }}>진행</th><th>정답률</th><th /></tr></thead>
      <tbody>
        {list.map((a) => (
          <tr key={a.id}>
            <th scope="row" className="p-mono"><b>학습지 {String(a.worksheet!.no).padStart(2, "0")}</b></th>
            <td>{FORMS[a.worksheet!.form as Form]?.label ?? a.worksheet!.form}</td>
            <td className="p-muted">{a.worksheet!.category}</td>
            <td className="p-mono">{md(kstDay(a.created_at))}</td>
            <td><span className="p-meter-row"><Bar done={a.done} total={a.total} /><em>{a.done}/{a.total}</em></span></td>
            <td className="p-mono">{a.rate === null ? "·" : `${a.rate}%`}</td>
            <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
              {a.rate !== null && a.rate < 100 ? <Link href={wrongHref(base, s, `w:${a.worksheet!.id}`, a.worksheet!.form)} className="p-wrong-link">오답학습지</Link> : null}
              <Link href={`${base}/worksheets/${a.worksheet!.id}`} style={{ color: "var(--wood)" }}>보기 →</Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

type Shelf = { id: string; title: string; part: string; subject: string; kind: string; layer: string | null }[];

const NOTE: Record<string, string> = {
  issued: "출제했습니다. 책 줄의 + 를 눌러 첫 숙제를 냅니다.",
  reissued: "다음 회차로 다시 출제했습니다. 이 회차는 맞힌 문항도 처음부터 다시 받습니다.",
  canceled: "출제를 취소했습니다. 학생이 놓은 답과 유형 기록은 남아 있습니다.",
  homework: "숙제를 냈습니다. 학생 앱 「오늘」에 바로 놓입니다.",
  hwdeleted: "숙제 한 건을 지웠습니다.",
};
const ERR: Record<string, string> = {
  scope: "맡은 반 학생이 아니라서 바꿀 수 없습니다.",
  had: "이미 출제된 교재입니다. 한 번 더 돌리려면 표에서 재출제를 누릅니다.",
  range: "시작 번호를 적어 주세요.",
  order: "끝 번호가 시작 번호보다 앞입니다.",
  empty: "그 범위에 문항이 없습니다.",
  round: "아홉 번째 회차까지만 낼 수 있습니다.",
  fail: "저장하지 못했습니다. 한 번 더 눌러 주세요.",
  none: "출제할 교재를 하나 이상 골라 주세요.",
};

function Books({ hub, base, s, sp, shelf, units, pages }: { hub: Awaited<ReturnType<typeof studentHub>>; base: "/d" | "/t"; s: string; sp: SP; shelf: Shelf | null; units: UnitRun[]; pages: BpPage[] }) {
  const src = sp.src === "own" || sp.src === "market" ? sp.src : undefined;
  const last = lastSeqByIssue(hub.attempts);
  const here = `${base}/students?s=${s}&tab=books`;
  const keep = (extra: string) => `${here}${src ? `&src=${src}` : ""}${extra}`;
  // 숙제를 출제(회차)에 매단다. 예전 반 단위 숙제는 같은 책의 1회독 아래에 놓는다.
  const hwOf = (i: HubIssue) =>
    hub.assignments.filter((a) => a.textbook && (a.issue_id ? a.issue_id === i.id : a.textbook.id === i.textbook.id && i.round === 1));
  // 매쓰플랫처럼 새로 출제한 책이 맨 위에. 오늘 낸 것은 NEW.
  const rows = hub.issues.filter((i) => !src || i.textbook.kind === src).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = kstDay(new Date().toISOString());
  const fresh = (i: HubIssue) => kstDay(i.created_at) === today;
  const open = hub.issues.find((i) => i.id === sp.book) ?? null;
  const editing = sp.edit === "cancel";
  const tabs = [
    { key: "", label: "전체" },
    { key: "own", label: "parah" },
    { key: "market", label: "시중교재" },
  ];
  const hidden = (book?: string) => (
    <>
      <input type="hidden" name="base" value={base} />
      <input type="hidden" name="s" value={s} />
      {book ? <input type="hidden" name="book" value={book} /> : null}
    </>
  );
  const have = new Set(hub.issues.map((i) => i.textbook.id));
  return (
    <div className="p-stack" style={{ gap: 0 }}>
      {sp.ok && NOTE[sp.ok] ? <p className="p-flash">{sp.ok === "homework" && sp.n
            ? `${sp.n}문항을 숙제로 냈습니다. 학생 앱 「오늘」에 바로 놓입니다.`
            : sp.ok === "issued" && sp.n && Number(sp.n) > 1
              ? `${sp.n}권을 출제했습니다. 맨 위 NEW 줄의 + 를 눌러 숙제를 냅니다.`
              : NOTE[sp.ok]}</p> : null}
      {sp.err && ERR[sp.err] ? <p className="p-flash" data-k="err">{ERR[sp.err]}</p> : null}
      <div className="p-srcbar">
        {tabs.map((t) => (
          <Link key={t.key} href={`${here}${t.key ? `&src=${t.key}` : ""}`} aria-current={(src ?? "") === t.key ? "true" : undefined}>
            {t.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="p-empty" style={{ marginTop: 20 }}><span>{src ? "이 칸에 출제된 교재가 없습니다" : "아직 출제된 교재가 없습니다"}</span><span className="p-note">아래 「+ 다른 교재 출제」를 누르면 전체 교재 목록 창이 열립니다.</span></div>
      ) : (
        <table className="p-table p-books">
          <thead>
            <tr>
              <th style={{ width: 110 }}>과목</th><th>교재명</th><th>숙제</th><th>정답률</th><th style={{ textAlign: "right" }}>최근진도</th>
              <th style={{ width: editing ? 130 : 88 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => {
              const b = i.textbook;
              const steps = hub.twinSteps.get(b.id) ?? [];
              const list = hwOf(i);
              const ids = list.flatMap((a) => a.itemIds);
              const decided = list.filter((a) => a.rate !== null);
              const rate = decided.length ? Math.round(decided.reduce((n, a) => n + (a.rate ?? 0), 0) / decided.length) : null;
              const on = open?.id === i.id;
              return (
                <tr key={i.id} className={on ? "p-row-now" : undefined}>
                  <td className="p-muted">{b.subject}</td>
                  <th scope="row">
                    <Link href={on ? keep("") : keep(`&book=${i.id}`)} className="p-bookname">
                      <SpineChip title={b.title} />
                      {b.title}{b.part && b.part !== "전권" ? <small> {b.part}</small> : null}
                      {i.round > 1 ? <em className="p-round">{i.round}회독</em> : null}
                      {fresh(i) ? <em className="p-new">NEW</em> : null}
                    </Link>
                    <span className="p-badges">
                      {b.kind === "own" ? <i data-k="own">parah {b.layer ?? ""}</i> : null}
                      {steps.length ? <i data-k="twin" title={steps.map((n) => `STEP ${n} ${STEP[n]}`).join(" · ")}>쌍둥이 {steps.join("·")}</i> : null}
                      <i data-k="auto">자동 채점</i>
                    </span>
                  </th>
                  <td className="p-mono">{list.length ? `${list.length}건 · ${ids.length}문항` : <span className="p-muted">아직 없음</span>}</td>
                  <td className="p-mono">{rate === null ? "·" : `${rate}%`}</td>
                  <td className="p-mono" style={{ textAlign: "right", fontSize: 15 }}><b>{last.get(issueKey(b.id, i.round)) ?? "·"}</b></td>
                  <td style={{ textAlign: "right" }}>
                    {editing ? (
                      <form action={cancelIssueAction}>
                        {hidden()}
                        <input type="hidden" name="issue" value={i.id} />
                        <ConfirmButton
                          className="p-btn p-btn-wood"
                          message={`「${b.title}」${i.round > 1 ? ` ${i.round}회독` : ""} 출제를 취소합니다.\n\n이 회차에 낸 숙제 ${list.length}건이 함께 지워지고 되돌릴 수 없습니다.\n학생이 놓은 답과 유형분석 기록은 남습니다.`}
                        >
                          출제 취소
                        </ConfirmButton>
                      </form>
                    ) : (
                      <Link href={on ? keep("") : keep(`&book=${i.id}`)} className="p-open" data-on={on ? "" : undefined}>{on ? "접기" : "숙제 보기"}</Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {open && !editing && pages.length ? (
        <BookPages
          key={open.id}
          issueId={open.id}
          title={open.textbook.title}
          market={open.textbook.kind === "market"}
          base={base}
          s={s}
          pages={pages}
          steps={hub.twinSteps.get(open.textbook.id) ?? []}
          today={today}
        />
      ) : null}

      {open && !editing ? <IssuePanel wrong={(src) => wrongHref(base, s, src)} hub={hub} issue={open} list={hwOf(open)} lastSeq={last.get(issueKey(open.textbook.id, open.round)) ?? ""} hidden={hidden(open.id)} units={units} pickHref={(u) => keep(`&book=${open.id}&hf=${u.from}&ht=${u.to}&hu=${encodeURIComponent(u.part)}`)} picked={sp.hf && sp.ht ? { from: sp.hf, to: sp.ht, part: sp.hu ?? "" } : null} /> : null}

      <div className="p-books-foot">
        {rows.length ? (
          editing ? <Link href={keep(open ? `&book=${open.id}` : "")} className="p-btn p-btn-line">완료</Link> : <Link href={keep("&edit=cancel")} className="p-btn p-btn-ghost-on">출제 취소</Link>
        ) : null}
        {!editing && shelf ? (
          <ShelfDialog
            books={shelf.map((b) => ({ ...b, had: have.has(b.id) }))}
            action={issueBookAction}
            hidden={{ base, s, student: s }}
          />
        ) : null}
        <span className="p-note" style={{ marginLeft: "auto" }}>{editing ? "출제를 취소해도 학생이 놓은 답과 유형 기록은 지우지 않습니다." : "최근진도는 그 회차에 학생이 답을 놓은 가장 뒤 번호입니다."}</span>
      </div>

    </div>
  );
}

// 펼친 출제 한 건 — 그 회차의 숙제들과 숙제 내기, 재출제.
function IssuePanel({ wrong, hub, issue, list, lastSeq, hidden, units, pickHref, picked }: {
  wrong: (src: string) => string;
  hub: Awaited<ReturnType<typeof studentHub>>; issue: HubIssue; list: HubAssignment[]; lastSeq: string; hidden: React.ReactNode;
  units: UnitRun[]; pickHref: (u: UnitRun) => string; picked: { from: string; to: string; part: string } | null;
}) {
  const today = kstDay(new Date().toISOString());
  const next = lastSeq && /^\d+$/.test(lastSeq) ? String(Number(lastSeq) + 1).padStart(4, "0") : "";
  // 최근진도 다음 번호가 들어 있는 단원 — 칩에 표시만 한다
  const nowUnit = next ? units.find((u) => u.from <= next && next <= u.to)?.part : undefined;
  const later = hub.issues.some((x) => x.textbook.id === issue.textbook.id && x.round > issue.round);
  return (
    <section className="p-issue">
      <div className="p-issue-h">
        <div>
          <span className="p-kicker" style={{ border: 0, padding: 0 }}>{issue.round > 1 ? `${issue.round}회독` : "1회독"} · {md(kstDay(issue.created_at))} 출제</span>
          <h3 className="p-h2"><SpineChip title={issue.textbook.title} />{issue.textbook.title}<small> {volumeOf(issue.textbook)}</small></h3>
        </div>
        <div className="p-issue-acts">
        {list.some((a) => a.rate !== null && a.rate < 100) ? <Link href={wrong(`i:${issue.id}`)} className="p-btn p-btn-line">이 회차 오답학습지</Link> : null}
        {issue.latest && !later ? (
          <form action={reissueAction}>
            {hidden}
            <input type="hidden" name="issue" value={issue.id} />
            <ConfirmButton className="p-btn p-btn-line" message={`「${issue.textbook.title}」 ${issue.round + 1}회독을 출제합니다.\n${issue.round + 1}회독에서는 맞힌 문항도 처음부터 다시 받습니다.`}>
              {issue.round + 1}회독 재출제
            </ConfirmButton>
          </form>
        ) : null}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="p-note" style={{ padding: "8px 0 4px" }}>이 회차에 낸 숙제가 아직 없습니다.</p>
      ) : (
        <table className="p-table p-table-tight">
          <thead><tr><th>낸 날</th><th>번호</th><th>메모</th><th>마감</th><th style={{ width: 180 }}>진행</th><th>정답률</th><th /></tr></thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td className="p-mono">{md(kstDay(a.created_at))}</td>
                <th scope="row" className="p-mono">{a.seq_from === a.seq_to ? a.seq_from : `${a.seq_from}~${a.seq_to}`}</th>
                <td className="p-muted">{a.title || "·"}</td>
                <td className="p-mono" style={a.due_on === today ? { color: "var(--wood)", fontWeight: 700 } : undefined}>{a.due_on ? (a.due_on === today ? "오늘" : md(a.due_on)) : "·"}</td>
                <td><span className="p-meter-row"><Bar done={a.done} total={a.total} /><em>{a.done}/{a.total}</em></span></td>
                <td className="p-mono">{a.rate === null ? "·" : `${a.rate}%`}</td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {a.rate !== null && a.rate < 100 ? <Link href={wrong(`a:${a.id}`)} className="p-wrong-link">오답학습지</Link> : null}
                  {a.issue_id ? (
                    <form action={deleteHomeworkAction} style={{ display: "inline" }}>
                      {hidden}
                      <input type="hidden" name="assignment" value={a.id} />
                      <ConfirmButton className="p-link-btn" message="이 숙제를 지웁니다. 학생이 이미 놓은 답은 기록에 남습니다.">지우기</ConfirmButton>
                    </form>
                  ) : <span className="p-note" title="예전에 반 전체로 낸 숙제">반 숙제</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {units.length > 1 ? (
        <div className="p-units" aria-label="단원으로 범위 고르기">
          <span className="p-hwform-h">단원</span>
          {units.map((u) => (
            <Link key={u.part} href={pickHref(u)} className="p-unit" aria-current={picked?.part === u.part ? "true" : undefined} data-now={nowUnit === u.part ? "" : undefined}>
              <b>{u.part}</b>
              <span className="p-mono">{u.from}~{u.to}</span>
            </Link>
          ))}
        </div>
      ) : null}

      <form action={homeworkAction} className="p-hwform" key={picked ? `${picked.from}-${picked.to}` : "next"}>
        {hidden}
        <input type="hidden" name="issue" value={issue.id} />
        <span className="p-hwform-h">숙제 내기</span>
        <label className="p-field"><span>시작 번호</span><input name="from" inputMode="numeric" defaultValue={picked?.from ?? next} placeholder="0099" required /></label>
        <label className="p-field"><span>끝 번호</span><input name="to" inputMode="numeric" defaultValue={picked?.to ?? ""} placeholder="비우면 한 문항" /></label>
        <label className="p-field"><span>마감</span><input name="due" type="date" defaultValue={today} /></label>
        <label className="p-field" style={{ flex: "2 1 200px" }}><span>메모 · 선택</span><input name="title" defaultValue={picked?.part ?? ""} placeholder="p.84~88 · 나머지정리" /></label>
        <button className="p-btn p-btn-ember">숙제 내기</button>
      </form>
      {picked ? <p className="p-note">「{picked.part}」 전체 범위를 채워 두었습니다. 끝 번호를 줄여서 나눠 낼 수 있습니다.</p> : next ? <p className="p-note">시작 번호는 최근진도 {lastSeq} 다음으로 채워 두었습니다.</p> : null}
    </section>
  );
}

function Reports({ hub, s, director }: { hub: Awaited<ReturnType<typeof studentHub>>; s: string; director: boolean }) {
  const now = kstDay(new Date().toISOString()).slice(0, 7);
  return (
    <div className="p-stack" style={{ gap: 14 }}>
      {director && (
        <div className="p-books-foot" style={{ borderTop: 0, paddingTop: 0 }}>
          <Link href={`/d/reports?m=${now}&s=${s}`} className="p-btn p-btn-line">{Number(now.slice(5))}월 보고서 쓰기 →</Link>
          <span className="p-note">비교는 지난달의 이 학생이 기본, 반 평균은 켤 때만. 등수는 두지 않습니다.</span>
        </div>
      )}
      {hub.reports.length === 0 ? <p className="p-note">아직 쓴 보고서가 없습니다.</p> : (
        <table className="p-table">
          <thead><tr><th>달</th><th>상태</th><th>마지막 손질</th><th /></tr></thead>
          <tbody>
            {hub.reports.map((r) => (
              <tr key={r.period}>
                <th scope="row" className="p-mono"><b>{r.period.replace("-", ".")}</b></th>
                <td style={{ color: r.status === "sent" ? "var(--moss)" : "var(--wood)" }}>{r.status === "sent" ? "보냄" : "초안"}</td>
                <td className="p-mono">{md(kstDay(r.updated_at))}</td>
                <td style={{ textAlign: "right" }}>{director ? <Link href={`/d/reports?m=${r.period}&s=${s}`} style={{ color: "var(--wood)" }}>열기 →</Link> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!director && <p className="p-note">보고서는 원장·부원장만 쓰고 보냅니다.</p>}
    </div>
  );
}

export default async function StudentsDesk({ me, base, sp }: { me: Me; base: "/d" | "/t"; sp: SP }) {
  const tree = await hubTree(me);
  const all = tree.flatMap((k) => k.students.map((x) => ({ x, k })));
  const pick = sp.s ? all.find((e) => e.x.id === sp.s) : undefined;
  // 학원 등록일(원장 12-16) — 머리 설명 줄 끝에. enrolled_on 칸이 없으면 계정 만든 날
  let pickSince = "";
  if (pick) {
    const db = createSupabaseAdmin();
    const [{ data: pr }, en] = await Promise.all([
      db.from("profiles").select("created_at").eq("id", pick.x.id).maybeSingle(),
      db.from("student_details").select("enrolled_on").eq("student_id", pick.x.id).maybeSingle(),
    ]);
    pickSince = dotDay(enrolledDay(en.error ? null : (en.data?.enrolled_on as string | null), pr?.created_at as string | undefined));
  }
  const klass = !pick ? tree.find((k) => k.id === sp.c) ?? tree.find((k) => k.id !== "none") ?? tree[0] : undefined;
  const tab = tabOf(sp.tab);
  const director = me.role !== "teacher";
  const hub = pick ? await studentHub(pick.x.id, pick.k.id === "none" ? null : pick.k.id) : null;
  const shelf: Shelf | null =
    pick && tab === "books"
      ? // 쌍둥이 문항 묶음(층 없는 자체 교재)은 학생에게 쥐여 주는 책이 아니다.
        (((await createSupabaseAdmin().from("textbooks").select("id, title, part, subject, kind, layer").order("title").order("part")).data ?? []) as Shelf).filter(
          (b) => b.kind !== "own" || !!b.layer
        )
      : null;

  // 펼친 책의 단원과 번호 범위 — 한 권 안에서 단원으로 숙제 범위를 고른다
  const openBook = hub && tab === "books" && sp.book ? hub.issues.find((i) => i.id === sp.book)?.textbook.id : undefined;
  const units: UnitRun[] = openBook
    ? unitRuns(await allRowsOr<{ part: string; seq: string }>(() => createSupabaseAdmin().from("items").select("part, seq").eq("textbook_id", openBook).is("twin_step", null).order("id")))
    : [];

  // 펼친 책의 쪽과 문항 — 매쓰플랫 교재 화면처럼 쪽마다 문항·정답·채점(원장 12-16). 쪽 정보가 없는 문항은 단원 안에서 열 문항씩.
  const openIssue = hub && tab === "books" && sp.book && sp.edit !== "cancel" ? hub.issues.find((i) => i.id === sp.book) : undefined;
  const bookPages: BpPage[] = [];
  if (openIssue && hub) {
    const db = createSupabaseAdmin();
    const rows = await allRowsOr<{ id: string; seq: string; book_no: string; part: string; page: number | null; parah_code: string }>(() =>
      db.from("items").select("id, seq, book_no, part, page, parah_code").eq("textbook_id", openIssue.textbook.id).is("twin_step", null).order("seq").order("id")
    );
    const codes = [...new Set(rows.map((r) => r.parah_code).filter(Boolean))];
    const [types, ans] = await Promise.all([
      codes.length ? allRowsOr<{ code: string; name: string }>(() => db.from("types").select("code, name").in("code", codes).order("code")) : Promise.resolve([]),
      // 정답은 원장·부원장 화면에서만(교재와 정답 화면과 같은 원칙)
      director
        ? allRowsOr<{ item_id: string; answer: string }>(() => db.from("item_answers").select("item_id, answer, items!inner(textbook_id)").eq("items.textbook_id", openIssue.textbook.id).order("item_id"))
        : Promise.resolve([]),
    ]);
    const nameOf = new Map(types.map((t) => [t.code, t.name]));
    const ansOf = new Map(ans.map((a) => [a.item_id, a.answer]));
    const v = verdictsByRound(hub.attempts.filter((a) => a.textbook_id === openIssue.textbook.id));
    const mark = (id: string) => {
      const f = v.get(openIssue.round > 1 ? `${openIssue.round}:${id}` : id)?.[0];
      return f === "correct" ? "o" : f === "wrong" ? "x" : f === "pending" ? "p" : "";
    };
    for (const r of rows) {
      const item = { seq: r.seq, no: r.book_no && r.book_no !== r.seq ? r.book_no : r.seq, code: r.parah_code, name: nameOf.get(r.parah_code) ?? "", ans: ansOf.get(r.id) ?? "", v: mark(r.id) } as const;
      const last = bookPages[bookPages.length - 1];
      if (typeof r.page === "number") {
        if (last && last.page === r.page && last.unit === r.part) last.items.push(item);
        else bookPages.push({ key: `p${r.page}:${r.seq}`, label: `${r.page}쪽`, unit: r.part, page: r.page, items: [item] });
      } else if (last && last.page === null && last.unit === r.part && last.items.length < 10) {
        last.items.push(item);
      } else {
        bookPages.push({ key: `n${r.seq}`, label: r.seq, unit: r.part, page: null, items: [item] });
      }
    }
    for (const p of bookPages) if (p.page === null && p.items.length > 1) p.label = `${p.items[0].seq}~${p.items[p.items.length - 1].seq}`;
  }

  // 반 전체 숙제에 쓸 책 — 원장·부원장만, 과정 순으로
  const classBooks =
    !pick && klass && director
      ? (((await createSupabaseAdmin().from("textbooks").select("id, title, part, subject, kind, layer")).data ?? []) as Shelf)
          .filter((b) => b.kind !== "own" || !!b.layer)
          .sort((a, b) => courseOrder(a.subject, b.subject) || a.title.localeCompare(b.title, "ko"))
          .map((b) => ({ id: b.id, label: b.part && b.part !== "전권" ? `${b.title} · ${b.part}` : b.title, course: b.subject }))
      : null;

  const month = kstDay(new Date().toISOString()).slice(0, 7);
  const monthLanes = hub ? laneStats(hub.attempts.filter((r) => kstDay(r.created_at).startsWith(month)), hub.sheetItems) : null;
  const openTasks = hub ? hub.assignments.filter((a) => a.total === 0 || a.done < a.total).length : 0;

  return (
    <div className="p-desk">
      <Mast
        word="students"
        title={pick ? `${pick.x.name} 학생 수업` : klass ? `${klass.name} 전체` : "학생"}
        note={pick ? [pick.x.grade, pick.x.school, pick.k.name, pick.x.login_id, pickSince && `${pickSince} 등록`].filter(Boolean).join(" · ") : "왼쪽에서 반의 전체나 학생 한 명을 고릅니다"}
        aside={
          pick && monthLanes ? (
            <>
              <Num n={openTasks} label="남은 과제" />
              <Num n={monthLanes.sheet.items + monthLanes.book.items} label={`${Number(month.slice(5))}월 문항`} />
              <Num n={monthLanes.book.items + monthLanes.sheet.items ? `${Math.round(((monthLanes.sheet.first + monthLanes.book.first) / (monthLanes.sheet.items + monthLanes.book.items)) * 100)}%` : "·"} label="정답률" />
            </>
          ) : klass ? <Num n={klass.students.length} label="학생" /> : undefined
        }
      />
      <Tree tree={tree} base={base} s={pick?.x.id} c={klass?.id} />
      <main className="p-main" style={{ gap: 24 }}>
        {pick && hub ? (
          <>
            <Tabs base={base} s={pick.x.id} tab={tab} />
            {tab === "history" && <History hub={hub} base={base} s={pick.x.id} day={sp.day} />}
            {tab === "today" && <Today hub={hub} />}
            {tab === "types" && <Types hub={hub} />}
            {tab === "mistakes" && <MistakeMap s={pick.x.id} base={base} term={sp.term} ok={sp.ok} />}
            {tab === "sheets" && <Sheets hub={hub} base={base} s={pick.x.id} ok={sp.ok} n={sp.n} />}
            {tab === "books" && <Books hub={hub} base={base} s={pick.x.id} sp={sp} shelf={shelf} units={units} pages={bookPages} />}
            {tab === "reports" && <Reports hub={hub} s={pick.x.id} director={director} />}
          </>
        ) : klass ? (
          <ClassRoster k={klass} base={base} books={classBooks} />
        ) : (
          <div className="p-empty"><span>아직 학생이 없습니다</span><span className="p-note">Admin에서 학생을 등록하고 반에 넣으면 여기에 나무가 생깁니다.</span></div>
        )}
      </main>
    </div>
  );
}
