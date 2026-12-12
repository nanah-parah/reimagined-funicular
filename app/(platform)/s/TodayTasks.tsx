import Link from "next/link";
import type { Assignment } from "@/lib/platform/studentData";
import { assignmentTitle, bookLabel } from "@/lib/platform/studentData";
import { spineName, spineTone } from "@/lib/platform/bookSpine";

type Row = { a: Assignment; total: number; done: number };
type Book = { id: string; title: string; round: number };

const todayKST = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
function due(d: string | null) {
  if (!d) return "";
  if (d === todayKST()) return "오늘";
  const [, m, day] = d.split("-");
  return `${Number(m)}.${Number(day)}`;
}
const spineOf = (a: Assignment) => (a.worksheet ? { name: "SHEET", tone: 6 } : { name: spineName(a.textbook?.title ?? ""), tone: spineTone(a.textbook?.title ?? "") });
const pct = (r: Row) => (r.total ? Math.round((r.done / r.total) * 100) : 0);

function Spine({ a }: { a: Assignment }) {
  const s = spineOf(a);
  return (
    <span className="s-spine" aria-hidden="true" data-tone={s.tone} data-ko={/[가-힣]/.test(s.name) ? "" : undefined}>
      {s.name}
    </span>
  );
}

function Shelf({ books }: { books: Book[] }) {
  if (!books.length) return null;
  return (
    <div className="tt-shelf" aria-label="출제된 교재">
      {books.map((b) => (
        <Link key={b.id} href={`/s/b/${b.id}`} className="tt-shelf-book" data-tone={spineTone(b.title)} title={b.title}>
          <span>{spineName(b.title)}</span>
        </Link>
      ))}
    </div>
  );
}

function Finished({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <details className="tt-done">
      <summary className="p-note">제출한 과제 {rows.length}</summary>
      {rows.map(({ a, total }) => (
        <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
          <span style={{ fontWeight: 500, fontSize: 14 }}>{bookLabel(a)} · {assignmentTitle(a)}</span>
          <span className="p-note">{total} / {total}</span>
        </Link>
      ))}
    </details>
  );
}

/* C 묶음: 지금 · 마감 지남 · 이번 주 · 그 뒤 */
function GroupTasks({ open, books, allDone }: { open: Row[]; books: Book[]; allDone: boolean }) {
  if (!open.length)
    return (
      <div className="tt-c-empty">
        <span className="tt-c-zero">0</span>
        <span>
          <b>{allDone ? "남은 과제" : "받은 과제"}</b>
          <span className="tt-k">{allDone ? "받은 과제를 모두 제출했습니다." : "선생님이 과제를 내면 마감별로 묶여 놓입니다."}</span>
        </span>
        <Shelf books={books} />
      </div>
    );
  const t = todayKST();
  const week = new Date(Date.parse(t) + 7 * 86400_000).toISOString().slice(0, 10);
  const [now, ...rest] = open;
  const groups: [string, Row[]][] = [
    ["마감 지남", rest.filter((r) => r.a.due_on && r.a.due_on < t)],
    ["이번 주", rest.filter((r) => r.a.due_on && r.a.due_on >= t && r.a.due_on <= week)],
    ["그 뒤 · 마감 없음", rest.filter((r) => !r.a.due_on || r.a.due_on > week)],
  ];
  return (
    <div className="tt-c">
      <Link href={`/s/a/${now.a.id}`} className="tt-c-now">
        <span className="tt-c-tag">지금</span>
        <span className="tt-c-now-main">
          <span className="tt-k">{bookLabel(now.a)}</span>
          <span className="tt-c-now-title">{assignmentTitle(now.a)}</span>
        </span>
        <span className="tt-c-now-n"><b>{now.done}</b> / {now.total}</span>
        <span className="tt-bar"><i style={{ width: `${pct(now)}%` }} /></span>
      </Link>
      {groups.filter(([, g]) => g.length).map(([name, g]) => (
        <section key={name} className="tt-c-group">
          <h3><span>{name}</span><span>{g.length}</span></h3>
          {g.map((r) => (
            <Link key={r.a.id} href={`/s/a/${r.a.id}`} className="tt-c-row">
              <Spine a={r.a} />
              <span className="tt-c-row-t"><span className="tt-k">{bookLabel(r.a)}</span> {assignmentTitle(r.a)}</span>
              <span className="tt-c-row-d">{r.a.due_on ? due(r.a.due_on) : ""}</span>
              <span className="tt-c-row-n">{r.done} / {r.total}</span>
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}

// 오늘의 과제(원장 12-13 C 묶음): 지금 한 장, 아래로 마감 지남 · 이번 주 · 그 뒤 · 마감 없음.
export function TodayTasks({ open, finished, books }: { open: Row[]; finished: Row[]; books: Book[] }) {
  const allDone = finished.length > 0;
  return (
    <section className="p-stack tt" aria-label="오늘의 과제">
      <div className="p-section-head">
        <h2 className="p-h2">오늘의 과제</h2>
        <span className="p-label">{open.length ? `남은 ${open.length}` : ""}</span>
      </div>
      <GroupTasks open={open} books={books} allDone={allDone} />
      <Finished rows={finished} />
    </section>
  );
}
