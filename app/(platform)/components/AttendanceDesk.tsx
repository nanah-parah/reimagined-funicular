import Link from "next/link";
import type { Me } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { hubTree, type TreeClass } from "@/lib/platform/studentHub";
import { allRowsOr } from "@/lib/platform/allRows";
import { kstDay } from "@/lib/platform/ledger";
import { shiftDay } from "@/lib/platform/hub";
import {
  CELL, STATE_LABEL, dayLabel, kstTime, lateOn, meetsOn, monthCount, monthDays, parseSchedule, shiftMonth, stateOf, weekday, type Mark,
} from "@/lib/platform/attendance";
import { smsLogOf, smsState, type LogRow } from "@/lib/platform/attendanceSms";
import { markAction } from "../d/attendance/actions";
import ClassMarkBox from "./ClassMarkBox";
import StudentMark from "./StudentMark";
import Mast, { Num } from "./Mast";
import SmsPanel from "./SmsPanel";

// 출결 — 매쓰플랫 「출결」의 흐름: 반마다 학생 이름 옆에서 등원 → 하원, 여러 명은 반 전체로, 시각은 고칠 수 있게.
// 파라는 여기에 결석과 메모를 더하고, 반의 수업 시간(관리 › 반 편성)으로 오늘 수업 있는 반을 먼저 세운다.
// 하루 화면과 한 달 표 두 갈래. 한 달 표는 내려받는다.

type SP = { day?: string; view?: string; month?: string; ok?: string; err?: string; n?: string; sms?: string; why?: string };
type Row = Mark & { student_id: string; day: string };

const DAYS = "일월화수목금토";
const ERR: Record<string, string> = {
  scope: "담당하는 반 학생만 찍을 수 있습니다.",
  time: "시각은 16:30 처럼 적습니다.",
  order: "하원 시각이 등원보다 앞설 수 없습니다.",
  fail: "저장하지 못했습니다. 잠시 뒤 다시 누릅니다.",
  sql: "출결 표가 아직 없습니다. 출결 SQL 을 먼저 실행합니다.",
  act: "알 수 없는 동작입니다.",
  pick: "학생을 먼저 고릅니다.",
};

export default async function AttendanceDesk({ me, base, sp }: { me: Me; base: "/d" | "/t"; sp: SP }) {
  const admin = createSupabaseAdmin();
  const today = kstDay(new Date().toISOString());
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day! : today;
  const view = sp.view === "month" ? "month" : "day";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : day.slice(0, 7);
  const tree = (await hubTree(me)).filter((k) => k.students.length);
  const ids = tree.flatMap((k) => k.students.map((s) => s.id));

  const days = monthDays(month);
  const range = view === "month" ? [days[0], days[days.length - 1]] : [day, day];
  let missing = false;
  let rows: Row[] = [];
  if (ids.length) {
    const { error } = await admin.from("attendance").select("day").limit(1);
    missing = !!error;
    if (!missing)
      rows = await allRowsOr<Row>(() =>
        admin.from("attendance").select("student_id, day, in_at, out_at, absent, memo").in("student_id", ids).gte("day", range[0]).lte("day", range[1]).order("day").order("student_id")
      );
  }
  const markOf = new Map(rows.map((r) => [`${r.student_id}|${r.day}`, r]));

  // 학부모 출결 문자 — 하루 화면에서만. 줄마다 '문자' 표시와 맨 아래 칸
  const sms = view === "day" && !missing ? await smsState(admin) : null;
  const smsLog = sms?.sql ? await smsLogOf(day, ids) : [];
  const smsOf = new Map<string, LogRow["status"]>();
  for (const r of smsLog) {
    if (r.kind === "test" || !r.student_id) continue;
    const k = `${r.student_id}|${r.kind}`;
    // 받는 분이 여럿이면 하나라도 실패한 것을 먼저 보인다
    if (smsOf.get(k) !== "failed") smsOf.set(k, r.status === "failed" ? "failed" : smsOf.get(k) === "sent" ? "sent" : r.status);
  }
  const names = new Map(tree.flatMap((k) => k.students.map((x) => [x.id, x.name] as const)));
  const here = `${base}/attendance?view=${view}${view === "month" ? `&month=${month}` : `&day=${day}`}`;

  // 오늘 수업 있는 반 먼저
  const meets = (k: TreeClass) => meetsOn(k.schedule, day);
  const ordered = [...tree].sort((a, b) => Number(meets(b)) - Number(meets(a)));
  const todayIds = ordered.filter(meets).flatMap((k) => k.students.map((s) => s.id));
  const dayStates = (list: string[]) => list.map((id) => stateOf(markOf.get(`${id}|${day}`)));
  const st = dayStates(todayIds.length ? todayIds : ids);
  const cameN = st.filter((x) => x === "in" || x === "out").length;

  return (
    <div className="p-desk">
      <Mast
        word="attendance"
        title="출결"
        note={view === "day" ? `${dayLabel(day)}${day === today ? " · 오늘" : ""} · 반마다 이름 옆에서 등원과 하원을 찍습니다` : `${Number(month.slice(5))}월 한 달 표`}
        aside={
          view === "day" ? (
            <>
              <Num n={cameN} of={st.length} label={todayIds.length ? `${day === today ? "오늘" : "이날"} 수업 반 등원` : "등원"} />
              <Num n={st.filter((x) => x === "absent").length} label="결석" />
            </>
          ) : undefined
        }
      />
      <main className="p-main" style={{ gap: 28 }}>
        <div className="p-att-bar">
          <div className="p-segs">
            <Link href={`${base}/attendance?view=day&day=${day}`} aria-current={view === "day" ? "true" : undefined}>하루</Link>
            <Link href={`${base}/attendance?view=month&month=${month}`} aria-current={view === "month" ? "true" : undefined}>한 달</Link>
          </div>
          {view === "day" ? (
            <div className="p-att-nav">
              <Link href={`${base}/attendance?view=day&day=${shiftDay(day, -1)}`} aria-label="전날">←</Link>
              <b>{dayLabel(day)}</b>
              <Link href={`${base}/attendance?view=day&day=${shiftDay(day, 1)}`} aria-label="다음 날">→</Link>
              {day !== today ? <Link href={`${base}/attendance?view=day`} className="p-att-today">오늘로</Link> : null}
            </div>
          ) : (
            <div className="p-att-nav">
              <Link href={`${base}/attendance?view=month&month=${shiftMonth(month, -1)}`} aria-label="지난달">←</Link>
              <b>{month.slice(0, 4)}. {Number(month.slice(5))}월</b>
              <Link href={`${base}/attendance?view=month&month=${shiftMonth(month, 1)}`} aria-label="다음 달">→</Link>
              <a href={`${base}/attendance/csv?month=${month}`} className="p-btn p-btn-line" style={{ marginLeft: 12 }}>내려받기</a>
            </div>
          )}
        </div>

        {sp.err && ERR[sp.err] ? <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{ERR[sp.err]}</p> : null}
        {sp.ok === "in" || sp.ok === "out" ? <p className="p-note">{Number(sp.n) ? `${sp.n}명을 ${sp.ok === "in" ? "등원" : "하원"}으로 찍었습니다.` : "찍을 학생이 남아 있지 않습니다."}</p> : null}

        {missing ? (
          <div className="p-empty">
            <span>출결 표가 아직 없습니다</span>
            <span className="p-note">Supabase SQL Editor 에서 출결 SQL 을 한 번 실행하면 이 화면이 열립니다.</span>
          </div>
        ) : tree.length === 0 ? (
          <div className="p-empty"><span>반에 든 학생이 없습니다</span><span className="p-note">관리 › 반 편성에서 학생을 반에 넣으면 여기에 나옵니다.</span></div>
        ) : view === "day" ? (
          ordered.map((k, i) => <DayClass key={k.id} k={k} day={day} today={today} markOf={markOf} smsOf={smsOf} smsOn={!!sms?.on} here={here} base={base} first={i === 0 || meets(k) !== meets(ordered[i - 1])} meets={meets(k)} />)
        ) : (
          ordered.map((k) => <MonthClass key={k.id} k={k} days={days} markOf={markOf} base={base} />)
        )}
        {view === "day" && !missing && day !== today ? (
          <p className="p-note">지난 날의 등원은 수업 시작 시각으로 찍힙니다. 실제 시각은 줄 끝의 시각에서 고칩니다. 지난 날은 학부모 문자가 나가지 않습니다.</p>
        ) : null}
        {sms ? <SmsPanel me={me} state={sms} log={smsLog} names={names} day={day} today={today} here={here} sp={sp} /> : null}
      </main>
    </div>
  );
}

function Hidden({ student, day, here, start }: { student: string; day: string; here: string; start: string | null }) {
  return (
    <>
      <input type="hidden" name="student" value={student} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="back" value={here} />
      {start ? <input type="hidden" name="start" value={start} /> : null}
    </>
  );
}

function Act({ act, label, className = "p-att-btn", ...h }: { act: string; label: string; className?: string; student: string; day: string; here: string; start: string | null }) {
  return (
    <form action={markAction}>
      <Hidden {...h} />
      <button className={className} name="act" value={act}>{label}</button>
    </form>
  );
}

// 시각 옆 작은 표시: 학부모 문자가 나갔는지
function SmsMark({ st }: { st?: LogRow["status"] }) {
  if (!st) return null;
  return (
    <small className="p-att-sms" data-st={st} title={st === "sent" ? "학부모 문자 나감" : st === "failed" ? "학부모 문자 실패 · 맨 아래에서 다시 보냅니다" : "학부모 문자 대기 · 학원 맥이 보냅니다"}>
      {st === "failed" ? "문자 실패" : "문자"}
    </small>
  );
}

function DayClass({ k, day, today, markOf, smsOf, smsOn, here, base, first, meets }: {
  k: TreeClass; day: string; today: string; markOf: Map<string, Row>; smsOf: Map<string, LogRow["status"]>; smsOn: boolean; here: string; base: string; first: boolean; meets: boolean;
}) {
  const { time } = parseSchedule(k.schedule);
  const marks = k.students.map((s) => ({ s, m: markOf.get(`${s.id}|${day}`) }));
  const count = (x: string) => marks.filter(({ m }) => stateOf(m) === x).length;
  const left = marks.filter(({ m }) => stateOf(m) === "none");
  const inNow = marks.filter(({ m }) => stateOf(m) === "in");
  return (
    <>
      {first && !meets ? <h2 className="p-att-group">{day === today ? "오늘" : "이날"} 수업이 없는 반</h2> : null}
      <section className="p-att-class" data-off={meets ? undefined : ""}>
        <div className="p-att-h">
          <div>
            <h3 className="p-h2">{k.name}</h3>
            <span className="p-note">{k.schedule || "수업 시간 미정"}</span>
          </div>
          <span className="p-att-count">
            등원 <b>{count("in")}</b> · 하원 <b>{count("out")}</b> · 결석 <b>{count("absent")}</b> · 미처리 <b>{count("none")}</b>
          </span>
          {k.id !== "none" && (left.length || (day === today && inNow.length)) ? (
            <ClassMarkBox
              name={k.name}
              toIn={left.map(({ s }) => ({ id: s.id, name: s.name }))}
              toOut={inNow.map(({ s }) => ({ id: s.id, name: s.name }))}
              day={day}
              isToday={day === today}
              start={time}
              here={here}
              sms={smsOn}
            />
          ) : null}
        </div>
        <table className="p-table p-att-table">
          <thead>
            <tr><th>이름</th><th>상태</th><th>등원</th><th>하원</th><th>메모</th><th /></tr>
          </thead>
          <tbody>
            {marks.map(({ s, m }) => {
              const state = stateOf(m);
              const h = { student: s.id, day, here, start: time };
              const late = m ? lateOn(m.in_at, day, k.schedule) : null;
              return (
                <tr key={s.id} data-state={state}>
                  <th scope="row"><Link href={`${base}/students?s=${s.id}`}><b>{s.name}</b></Link> <span className="p-muted" style={{ fontSize: 12 }}>{s.school}</span></th>
                  <td><span className="p-att-state" data-state={state}>{STATE_LABEL[state]}</span></td>
                  <td className="p-mono">
                    {m?.in_at ? (
                      <>{kstTime(m.in_at)}{late ? <em className="p-att-late"> +{late}분</em> : null}<SmsMark st={smsOf.get(`${s.id}|in`)} /></>
                    ) : state === "absent" ? "·" : <StudentMark student={s.id} name={s.name} act="in" day={day} isToday={day === today} start={time} back={here} sms={smsOn} />}
                  </td>
                  <td className="p-mono">
                    {m?.out_at ? <>{kstTime(m.out_at)}<SmsMark st={smsOf.get(`${s.id}|out`)} /></> : state === "in" && day === today ? <StudentMark student={s.id} name={s.name} act="out" day={day} isToday start={time} back={here} sms={smsOn} /> : "·"}
                  </td>
                  <td>
                    <form action={markAction} className="p-att-memo">
                      <Hidden {...h} />
                      <input type="hidden" name="act" value="memo" />
                      <input name="memo" defaultValue={m?.memo ?? ""} placeholder="메모 · Enter" aria-label={`${s.name} 메모`} maxLength={200} />
                    </form>
                  </td>
                  <td className="p-att-more">
                    {state !== "absent" ? <Act act="absent" label="결석" className="p-link-btn" {...h} /> : null}
                    {state !== "none" ? <Act act="clear" label="지우기" className="p-link-btn" {...h} /> : null}
                    <details>
                      <summary className="p-link-btn">시각</summary>
                      <form action={markAction} className="p-att-time">
                        <Hidden {...h} />
                        <input type="hidden" name="act" value="time" />
                        <label>등원<input type="time" name="in" defaultValue={kstTime(m?.in_at ?? null) || time || ""} /></label>
                        <label>하원<input type="time" name="out" defaultValue={kstTime(m?.out_at ?? null)} /></label>
                        <button className="p-btn p-btn-line">저장</button>
                      </form>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

function MonthClass({ k, days, markOf, base }: { k: TreeClass; days: string[]; markOf: Map<string, Row>; base: string }) {
  const { days: on } = parseSchedule(k.schedule);
  return (
    <section className="p-att-class">
      <div className="p-att-h">
        <div>
          <h3 className="p-h2">{k.name}</h3>
          <span className="p-note">{k.schedule || "수업 시간 미정"}</span>
        </div>
        <span className="p-att-count">○ 등원 · ● 하원까지 · × 결석 · 진한 칸은 수업 요일</span>
      </div>
      <div className="p-att-grid-wrap">
        <table className="p-att-grid">
          <thead>
            <tr>
              <th scope="col">이름</th>
              {days.map((d) => (
                <th key={d} scope="col" data-on={on.includes(weekday(d)) ? "" : undefined} data-sun={weekday(d) === 0 ? "" : undefined}>
                  <b>{Number(d.slice(8))}</b>
                  <small>{DAYS[weekday(d)]}</small>
                </th>
              ))}
              <th scope="col">등원</th>
              <th scope="col">결석</th>
              <th scope="col">늦음</th>
            </tr>
          </thead>
          <tbody>
            {k.students.map((s) => {
              const ms = days.map((d) => markOf.get(`${s.id}|${d}`)).filter(Boolean) as Row[];
              const c = monthCount(ms, k.schedule);
              return (
                <tr key={s.id}>
                  <th scope="row"><Link href={`${base}/students?s=${s.id}`}>{s.name}</Link></th>
                  {days.map((d) => {
                    const m = markOf.get(`${s.id}|${d}`);
                    const state = stateOf(m);
                    const late = m ? lateOn(m.in_at, d, k.schedule) : null;
                    const tip = m ? [STATE_LABEL[state], m.in_at ? `등원 ${kstTime(m.in_at)}` : "", m.out_at ? `하원 ${kstTime(m.out_at)}` : "", late ? `${late}분 늦음` : "", m.memo].filter(Boolean).join(" · ") : "";
                    return (
                      <td key={d} data-on={on.includes(weekday(d)) ? "" : undefined} data-state={state} data-late={late ? "" : undefined} title={tip || undefined}>
                        <Link href={`${base}/attendance?view=day&day=${d}`} tabIndex={-1}>{CELL[state]}</Link>
                      </td>
                    );
                  })}
                  <td className="p-mono">{c.came}</td>
                  <td className="p-mono">{c.absent || ""}</td>
                  <td className="p-mono">{c.late || ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
