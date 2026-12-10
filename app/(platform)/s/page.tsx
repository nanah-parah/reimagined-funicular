import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/platform/session";
import { bookLabel, myAssignments, sheetItems } from "@/lib/platform/studentData";
import { logoutAction } from "../login/actions";

export const metadata: Metadata = { title: "오늘 · parah maths" };
export const dynamic = "force-dynamic";

function due(d: string | null) {
  if (!d) return "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (d === today) return "오늘";
  const [, m, day] = d.split("-");
  return `${Number(m)}.${Number(day)}`;
}

const COUNT = ["no tasks", "one task", "two tasks", "three tasks", "four tasks", "five tasks"];

export default async function StudentToday() {
  const me = (await getMe())!;
  const list = await myAssignments();
  const rows = await Promise.all(
    list.map(async (a) => {
      const items = await sheetItems(a, me.id);
      const done = items.filter((i) => i.state !== "open" && i.state !== "retry").length;
      return { a, total: items.length, done };
    })
  );
  const open = rows.filter((r) => r.total === 0 || r.done < r.total);
  const finished = rows.filter((r) => r.total > 0 && r.done >= r.total);
  const nowId = open[0]?.a.id;

  return (
    <main>
      <section className="p-pad p-stack" style={{ gap: 4, paddingBottom: 20 }}>
        <div className="p-lead">{open.length ? `${COUNT[Math.min(open.length, 5)] ?? `${open.length} tasks`}, one evening.` : "the desk is clear."}</div>
        <h1 className="p-word-m">Today</h1>
        <div className="p-stanza" style={{ marginTop: 6 }}>ANSWERS ARE CHECKED, NEVER SHOWN.</div>
      </section>

      <section className="p-stack" style={{ padding: "0 24px" }}>
        <div className="p-section-head">
          <h2 className="p-h2">오늘의 과제</h2>
          <span className="p-label">book · due</span>
        </div>

        {open.length === 0 && (
          <div className="p-empty" style={{ marginTop: 12 }}>
            <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>{finished.length ? "받은 과제를 모두 놓았습니다" : "아직 받은 과제가 없습니다"}</span>
            <span className="p-note">선생님이 과제를 내면 이 자리에 순서대로 놓입니다.</span>
          </div>
        )}

        {open.map(({ a, total, done }) => {
          const now = a.id === nowId;
          return (
            <Link key={a.id} href={`/s/a/${a.id}`} className={now ? "p-task p-task-now" : "p-task"}>
              <span className="p-stack" style={{ gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{bookLabel(a)}</span>
                <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>{a.title || `${a.seq_from}–${a.seq_to}번`}</span>
              </span>
              <span className="p-stack" style={{ alignItems: "flex-end", gap: 2 }}>
                <span style={{ fontFamily: "var(--label)", fontWeight: 700, fontSize: 11 }}>{now ? "now" : due(a.due_on)}</span>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{done} / {total}</span>
              </span>
            </Link>
          );
        })}

        {finished.length > 0 && (
          <details style={{ marginTop: 16 }}>
            <summary className="p-note" style={{ cursor: "pointer" }}>놓은 과제 {finished.length}</summary>
            {finished.map(({ a, total }) => (
              <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
                <span style={{ fontFamily: "var(--serif)", fontSize: 14 }}>{bookLabel(a)} · {a.title || `${a.seq_from}–${a.seq_to}번`}</span>
                <span className="p-note">{total} / {total}</span>
              </Link>
            ))}
          </details>
        )}
      </section>

      <section style={{ padding: "40px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="p-label">{me.name} · {me.loginId}</span>
        <form action={logoutAction}>
          <button className="p-link-btn">나가기</button>
        </form>
      </section>
    </main>
  );
}
