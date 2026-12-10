import Link from "next/link";
import type { BoardClass, BoardStudent } from "@/lib/platform/board";
import type { Ladder } from "@/lib/platform/rebuild";
import { seats } from "@/lib/platform/classes";
import { josa } from "@/lib/platform/accounts";

// 「내 반」 — 원장·부원장·강사가 같은 화면을 쓴다(캔버스 Teacher.dc).
// gradingHref: 채점함 주소(원장 /d/grading, 강사 /t/grading)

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

function StudentCard({ s, studentHref }: { s: BoardStudent; studentHref?: (id: string) => string }) {
  return (
    <article className="p-card">
      <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
        <h3 style={{ fontFamily: "var(--serif)", fontWeight: 600, fontSize: 17 }}>
          {studentHref ? <Link href={studentHref(s.id)}>{s.name}</Link> : s.name}
        </h3>
        <span className="p-note">{[s.grade, s.school].filter(Boolean).join(" · ")}</span>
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
                <span className="p-mono" style={{ fontWeight: 700 }}>{s.task.done} / {s.task.total}</span>
                <span className="p-muted" style={{ fontSize: 12 }}> · {s.task.title}{s.task.due ? ` · ${due(s.task.due)}` : ""}</span>
              </>
            ) : (
              <span className="p-muted">받은 과제 없음</span>
            )}
          </dd>
        </div>
        <div>
          <dt>오답 다시 풀기</dt>
          <dd>
            {s.ladder ? (
              <span className="p-stack" style={{ gap: 4 }}>
                <span className="p-mono" style={{ color: "var(--moss)", fontSize: 12 }}>
                  {s.ladder.code}
                  {s.ladders > 1 ? <span className="p-muted"> 외 {s.ladders - 1}유형</span> : null}
                </span>
                <LadderMini ladder={s.ladder} />
              </span>
            ) : (
              <span className="p-muted">놓친 문항 없음</span>
            )}
          </dd>
        </div>
      </dl>
      {s.pending > 0 && <p className="p-note" style={{ color: "var(--wood)" }}>선생님 확인을 기다리는 답 {s.pending}</p>}
    </article>
  );
}

export default function MyClasses({
  classes, who, gradingHref, studentHref, emptyNote,
}: {
  classes: BoardClass[];
  who: string;
  gradingHref: string;
  studentHref?: (id: string) => string;
  emptyNote: string;
}) {
  if (classes.length === 0) {
    return (
      <section className="p-stack" style={{ gap: 12 }}>
        <div className="p-section-head">
          <h1 className="p-title">내 반</h1>
          <span className="p-note">맡은 반의 학생만 보입니다</span>
        </div>
        <div className="p-empty">
          <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>아직 맡은 반이 없습니다</span>
          <span className="p-note">{emptyNote}</span>
        </div>
      </section>
    );
  }
  return (
    <>
      {classes.map((c) => {
        const pending = c.students.reduce((n, s) => n + s.pending, 0);
        return (
          <section key={c.id} className="p-stack" style={{ gap: 16 }}>
            <div className="p-stack" style={{ gap: 2 }}>
              <span className="p-note">{c.schedule ? `${c.schedule} · ` : ""}{c.mine === "co" ? "함께 보는 반 · 기록 열람만" : "담당"}</span>
              <h1 className="p-title" style={{ fontSize: 28 }}>{c.name}</h1>
            </div>
            <dl className="p-stats" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <div><dt>학생</dt><dd>{c.students.length} <span>/ {seats(c.students.length, c.capacity).label.split(" / ")[1]}명</span></dd></div>
              <div><dt>선생님 확인</dt><dd>{pending}</dd></div>
              <div><dt>오답 계단</dt><dd>{c.students.reduce((n, s) => n + s.ladders, 0)}</dd></div>
            </dl>
            {c.students.length === 0 ? (
              <div className="p-empty"><span className="p-note">아직 학생이 없습니다. 관리 → 반에서 넣습니다.</span></div>
            ) : (
              <div className="p-cards">
                {c.students.map((s) => <StudentCard key={s.id} s={s} studentHref={studentHref} />)}
              </div>
            )}
            {pending > 0 && (
              <p className="p-note">
                <Link href={gradingHref} style={{ color: "var(--wood)", fontWeight: 700 }}>채점함 →</Link>
              </p>
            )}
          </section>
        );
      })}
      <p className="p-note">{josa(who, ["은", "는"])} 맡은 반과 함께 보는 반의 기록만 이 화면에서 봅니다.</p>
    </>
  );
}
