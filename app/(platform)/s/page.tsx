import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/platform/session";
import { assignmentTitle, bookLabel, myAssignments, sheetItems } from "@/lib/platform/studentData";
import { logoutAction } from "../login/actions";
import { CheerOnEnter } from "../components/cheer/CatCheer";
import { enterCheerFor } from "@/lib/platform/cheerServer";

export const metadata: Metadata = { title: "오늘 · parah maths" };
export const dynamic = "force-dynamic";

function due(d: string | null) {
  if (!d) return "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (d === today) return "오늘";
  const [, m, day] = d.split("-");
  return `${Number(m)}.${Number(day)}`;
}


export default async function StudentToday() {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const [list, enter] = await Promise.all([myAssignments(), enterCheerFor(me.id)]);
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
      {enter && <CheerOnEnter moment={enter.moment} note={enter.note} />}
      {/* 오늘 화면 머리에만 로그인과 같은 숲 사진(원장 선택 12-11). 서재·기록은 종이 그대로 */}
      <section className="p-pad p-stack p-today-head" style={{ gap: 4 }}>
        <h1 className="p-word-m">today<i>.</i></h1>
        <div className="p-mline">{open.length ? `남은 과제 ${open.length}` : finished.length ? "오늘 낼 것은 다 냈습니다" : "받은 과제 0"}</div>
        <span className="p-today-credit" aria-hidden="true">사진 Michael Held, Unsplash</span>
      </section>

      <section className="p-stack" style={{ padding: "0 24px" }}>
        <div className="p-section-head">
          <h2 className="p-h2">오늘의 과제</h2>
          <span className="p-label">마감</span>
        </div>

        {open.length === 0 && (
          <div className="p-empty" style={{ marginTop: 12 }}>
            <span style={{ fontWeight: 500, fontSize: 15 }}>{finished.length ? "받은 과제를 모두 제출했습니다" : "아직 받은 과제가 없습니다"}</span>
            <span className="p-note">선생님이 과제를 내면 이 자리에 순서대로 놓입니다.</span>
          </div>
        )}

        {open.map(({ a, total, done }) => {
          const now = a.id === nowId;
          return (
            <Link key={a.id} href={`/s/a/${a.id}`} className={now ? "p-task p-task-now" : "p-task"}>
              <span className="p-stack" style={{ gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{bookLabel(a)}</span>
                <span style={{ fontWeight: 500, fontSize: 15 }}>{assignmentTitle(a)}</span>
              </span>
              <span className="p-stack" style={{ alignItems: "flex-end", gap: 2 }}>
                <span style={{ fontWeight: 700, fontSize: 12 }}>{now ? "지금" : due(a.due_on)}</span>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{done} / {total}</span>
              </span>
            </Link>
          );
        })}

        {finished.length > 0 && (
          <details style={{ marginTop: 16 }}>
            <summary className="p-note" style={{ cursor: "pointer" }}>제출한 과제 {finished.length}</summary>
            {finished.map(({ a, total }) => (
              <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
                <span style={{ fontWeight: 500, fontSize: 14 }}>{bookLabel(a)} · {assignmentTitle(a)}</span>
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
