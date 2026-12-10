import Link from "next/link";
import type { BoardClass, BoardStudent } from "@/lib/platform/board";
import type { Ladder } from "@/lib/platform/rebuild";
import { seats } from "@/lib/platform/classes";
import { josa } from "@/lib/platform/accounts";
import Mast, { Num } from "./Mast";

// Class — 원장·부원장·강사가 같은 화면을 쓴다(캔버스 Teacher.dc).
// base: 원장 /d, 강사 /t. 오른쪽 기둥의 길(학습지·채점·서재)이 그 밑으로 간다.

function due(d: string | null) {
  if (!d) return "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (d === today) return "마감 오늘";
  const [, m, day] = d.split("-");
  return `마감 ${Number(m)}.${Number(day)}`;
}

export function LadderMini({ ladder }: { ladder: Ladder }) {
  const now = ladder.status === "climbing" ? ladder.stage : -1;
  return (
    <span className="p-ladder" aria-label={`오답 계단 ${ladder.code}`}>
      <i data-on="true">ORIGIN</i>
      {ladder.rungs.map((r, k) => (
        <i key={r.step} data-on={r.state === "correct"} data-now={k === now}>
          {r.step}
          {k === now ? " · 지금" : ""}
        </i>
      ))}
      {ladder.status === "rebuilt" && <b>다시 세움</b>}
      {ladder.status === "stuck" && <b>선생님과</b>}
      {ladder.status === "no-seed" && <b>쌍둥이 없음 · 책 번호로</b>}
    </span>
  );
}

// 오답 계단 — 캔버스 그대로 선으로 그린 계단. ORIGIN 에서 시작해 맞힌 단은 먹선, 지금 단은 brass 굵은 선.
export function Stair({ ladder }: { ladder: Ladder }) {
  const n = ladder.rungs.length;
  const W = 240, H = 64, x0 = 6, base = 56, rise = Math.min(14, 40 / Math.max(n, 1));
  const run = (W - 44 - x0) / Math.max(n, 1);
  const now = ladder.status === "climbing" ? ladder.stage : -1;
  const segs = ladder.rungs.map((r, k) => {
    const x = x0 + 38 + k * run;
    const y = base - (k + 1) * rise;
    return { r, k, x, y, prevY: base - k * rise };
  });
  return (
    <svg className="p-stair" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMid meet" role="img" aria-label={`오답 계단 ${ladder.code}`}>
      <circle cx={x0} cy={base} r={2.6} fill="var(--pine)" />
      <line x1={x0} y1={base} x2={x0 + 38} y2={base} stroke="var(--pine)" strokeWidth={1.5} />
      <text x={x0 - 2} y={base + 11}>ORIGIN</text>
      {segs.map(({ r, k, x, y, prevY }) => {
        const done = r.state === "correct";
        const isNow = k === now;
        const c = done ? "var(--pine)" : isNow ? "var(--brass)" : "var(--smoke)";
        return (
          <g key={r.step}>
            <line x1={x} y1={prevY} x2={x} y2={y} stroke={done || isNow ? "var(--pine)" : "var(--smoke)"} strokeWidth={done || isNow ? 1.5 : 1} />
            <line x1={x} y1={y} x2={x + run} y2={y} stroke={c} strokeWidth={isNow ? 4 : done ? 1.5 : 1} />
            <text x={x + 3} y={y - 5} className={isNow ? "now" : undefined}>{isNow ? `${r.step} · 지금` : r.step}</text>
          </g>
        );
      })}
      {ladder.status === "rebuilt" && <text x={W - 4} y={base - n * rise - 5} textAnchor="end" className="now">다시 세움</text>}
    </svg>
  );
}

function StudentCard({ s, studentHref, gradingHref }: { s: BoardStudent; studentHref?: (id: string) => string; gradingHref: string }) {
  return (
    <article className="p-card">
      <div className="p-card-h">
        <h3>{studentHref ? <Link href={studentHref(s.id)}>{s.name}</Link> : s.name}</h3>
        <span>{[s.grade, s.school].filter(Boolean).join(" · ")}</span>
      </div>
      <dl className="p-card-rows">
        <div>
          <dt>진도</dt>
          <dd>{s.unit || <span className="p-muted">아직 놓은 답이 없습니다</span>}</dd>
        </div>
        <div>
          <dt>과제</dt>
          <dd>
            {s.task ? (
              <>
                <b>{s.task.done} / {s.task.total}</b>
                <span className="p-muted"> · {s.task.title}{s.task.due ? ` · ${due(s.task.due)}` : ""}</span>
              </>
            ) : (
              <span className="p-muted">받은 과제 없음</span>
            )}
          </dd>
        </div>
      </dl>
      <div className="p-card-stair">
        <div>
          <span>오답 다시 풀기</span>
          {s.ladder ? <code>{s.ladder.code}{s.ladders > 1 ? ` 외 ${s.ladders - 1}` : ""}</code> : null}
        </div>
        {s.ladder ? (
          s.ladder.status === "no-seed" ? <span className="p-note">쌍둥이 없음 · 책 번호로</span>
          : s.ladder.status === "stuck" ? <><Stair ladder={s.ladder} /><span className="p-note" style={{ color: "var(--wood)" }}>선생님과 함께</span></>
          : <Stair ladder={s.ladder} />
        ) : (
          <span className="p-note">놓친 문항 없음</span>
        )}
      </div>
      <div className="p-card-foot">
        {s.pending > 0 ? (
          <>
            <span>선생님 확인 {s.pending}</span>
            <Link href={gradingHref}>채점함</Link>
          </>
        ) : (
          <span className="p-muted">기다리는 답 없음</span>
        )}
      </div>
    </article>
  );
}

export default function MyClasses({
  classes, who, base, studentHref, emptyNote,
}: {
  classes: BoardClass[];
  who: string;
  base: "/d" | "/t";
  studentHref?: (id: string) => string;
  emptyNote: string;
}) {
  const gradingHref = `${base}/grading`;
  const all = classes.flatMap((c) => c.students);
  const pending = all.reduce((n, s) => n + s.pending, 0);
  const ladders = all.reduce((n, s) => n + s.ladders, 0);
  const cap = classes.reduce((n, c) => n + Number(seats(c.students.length, c.capacity).label.split(" / ")[1]), 0);

  return (
    <>
      <Mast
        word="class"
        title={classes.length ? `맡은 반 ${classes.length}` : "맡은 반"}
        note={classes.length ? classes.map((c) => c.name).join(" · ") : "맡은 반의 학생만 보입니다"}
        aside={classes.length ? (
          <>
            <Num n={all.length} of={cap} label="학생" />
            <Num n={pending} label="선생님 확인" />
            <Num n={ladders} label="오답 계단" />
          </>
        ) : undefined}
      />
      <div className="p-board">
        <div className="p-stack" style={{ gap: 48 }}>
          {classes.length === 0 ? (
            <div className="p-seat" style={{ minHeight: 220 }}>
              <b>0</b>
              <span style={{ color: "var(--pine)", fontSize: 14 }}>아직 맡은 반이 없습니다</span>
              <span>{emptyNote}</span>
            </div>
          ) : (
            classes.map((c) => {
              const cap1 = Number(seats(c.students.length, c.capacity).label.split(" / ")[1]);
              const empty = Math.max(0, cap1 - c.students.length);
              return (
                <section key={c.id} className="p-klass">
                  <div className="p-klass-h">
                    <h2>{c.name}</h2>
                    {c.schedule ? <span>{c.schedule}</span> : null}
                    <span>{c.students.length} / {cap1}명</span>
                    <span className="p-tag" style={c.mine === "co" ? { color: "var(--steel)" } : undefined}>{c.mine === "co" ? "함께 보는 반" : "담당"}</span>
                  </div>
                  <div className="p-cards">
                    {c.students.map((s) => <StudentCard key={s.id} s={s} studentHref={studentHref ?? ((id: string) => `${base}/students?s=${id}`)} gradingHref={gradingHref} />)}
                    {empty > 0 && (
                      <div className="p-seat">
                        <b>{empty}</b>
                        <span>빈자리 {empty} · 관리 → 반에서 학생을 넣습니다</span>
                      </div>
                    )}
                  </div>
                </section>
              );
            })
          )}
        </div>
        <aside className="p-rail">
          <div className="p-rail-h"><b>today</b><span>이 반에서 할 일</span></div>
          <nav className="p-go">
            <Link href={`${base}/worksheets`}>학습지 내기<span /></Link>
            <Link href={gradingHref}>서술형 채점{pending ? <em>{pending}</em> : <span />}</Link>
            <Link href={`${base}/library`}>풀이 영상 올리기<span /></Link>
          </nav>
          <p>{josa(who, ["은", "는"])} 맡은 반과 함께 보는 반의 기록만 이 화면에서 봅니다.</p>
        </aside>
      </div>
    </>
  );
}
