import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import { allRowsOr } from "@/lib/platform/allRows";
import { assignmentTitle, sheetItems, type Assignment } from "@/lib/platform/studentData";

export const metadata: Metadata = { title: "교재 · parah maths" };
export const dynamic = "force-dynamic";

type Issue = { id: string; round: number; created_at: string; textbook: { id: string; title: string; subject: string } | null };
type Hw = Assignment & { issue_id: string | null };

const day = (d: string | null) => {
  if (!d) return "마감 없음";
  const [, m, dd] = d.split("-");
  return `${Number(m)}.${Number(dd)}`;
};

// 학생 › 교재: 선생님이 출제한 책(회독마다 한 줄)과 그 책에서 받은 숙제
export default async function StudentBooks() {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const { data: issueRows } = await supabase
    .from("book_issues")
    .select("id, round, created_at, textbook:textbooks(id, title, subject)")
    .eq("student_id", me.id)
    .order("created_at", { ascending: false });
  const issues = ((issueRows ?? []) as unknown as Issue[]).filter((i) => i.textbook);
  const ids = issues.map((i) => i.id);
  const bookIds = [...new Set(issues.map((i) => i.textbook!.id))];

  const [hwRows, totals, tries] = await Promise.all([
    ids.length
      ? supabase
          .from("assignments")
          .select("id, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, round, issue_id, textbook:textbooks(id, title, subject, part), worksheet:worksheets(id, no, category, form)")
          .in("issue_id", ids)
          .order("created_at", { ascending: false })
          .then((r) => (r.data ?? []) as unknown as Hw[])
      : Promise.resolve([] as Hw[]),
    Promise.all(
      bookIds.map(async (b) => {
        const { count } = await supabase.from("items").select("id", { count: "exact", head: true }).eq("textbook_id", b).is("twin_step", null);
        return [b, count ?? 0] as const;
      })
    ),
    bookIds.length
      ? allRowsOr<{ item_id: string; round: number; items: { textbook_id: string } | null }>(() =>
          supabase.from("attempts").select("item_id, round, items!inner(textbook_id)").eq("student_id", me.id).in("items.textbook_id", bookIds).order("id")
        )
      : Promise.resolve([]),
  ]);
  const total = new Map(totals);
  // 이어 풀 쪽: 쪽 화면이 처음 여는 곳과 같게(아직 답을 넣지 않은 문항이 있는 첫 쪽)
  const pagesOf = new Map(
    await Promise.all(
      bookIds.map(async (b) => {
        const rows = await allRowsOr<{ id: string; seq: string; page: number | null }>(() =>
          supabase.from("items").select("id, seq, page").eq("textbook_id", b).is("twin_step", null).order("seq").order("id")
        );
        rows.sort((x, y) => x.seq.localeCompare(y.seq, "ko", { numeric: true }));
        return [b, rows] as const;
      })
    )
  );
  const solved = new Map<string, Set<string>>();
  for (const t of tries) {
    const k = `${t.items?.textbook_id}:${t.round ?? 1}`;
    if (!solved.has(k)) solved.set(k, new Set());
    solved.get(k)!.add(t.item_id);
  }
  const hw = await Promise.all(
    hwRows.map(async (a) => {
      const items = await sheetItems(a, me.id);
      const done = items.filter((i) => i.state !== "open" && i.state !== "retry").length;
      return { a, total: items.length, done };
    })
  );

  return (
    <main style={{ paddingBottom: 24 }}>
      <section className="p-stack" style={{ padding: "22px 24px 0", gap: 4 }}>
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h1 className="p-word-m">books<i>.</i></h1>
          <span className="p-label">{issues.length ? `교재 ${issues.length}` : ""}</span>
        </div>
      </section>

      {issues.length === 0 && (
        <section style={{ padding: "22px 24px 0" }}>
          <div className="p-empty">
            <span style={{ fontWeight: 500, fontSize: 15 }}>받은 교재 없음</span>
            <span className="p-note">선생님이 교재를 출제하면 이 자리에 놓입니다.</span>
          </div>
        </section>
      )}

      {issues.map((i) => {
        const b = i.textbook!;
        const n = total.get(b.id) ?? 0;
        const s = solved.get(`${b.id}:${i.round}`)?.size ?? 0;
        const tried = solved.get(`${b.id}:${i.round}`);
        const rows = pagesOf.get(b.id) ?? [];
        const resume = rows.every((r) => r.page != null) ? rows.find((r) => !tried?.has(r.id))?.page ?? null : null;
        const mine = hw.filter((h) => h.a.issue_id === i.id);
        const open = mine.filter((h) => h.total === 0 || h.done < h.total);
        const done = mine.filter((h) => h.total > 0 && h.done >= h.total);
        return (
          <section key={i.id} className="p-stack" style={{ padding: "22px 24px 0", gap: 8 }}>
            <Link href={`/s/b/${i.id}`} className="p-section-head s-book-head">
              <h2 className="p-h2">{b.title}</h2>
              <span className="p-label">{[b.subject, i.round > 1 ? `${i.round}회독` : ""].filter(Boolean).join(" · ")}</span>
            </Link>
            <div className="p-meter-row" aria-label={`푼 문항 ${s} / ${n}`}>
              <span className="p-meter"><i style={{ width: `${n ? Math.min(100, (s / n) * 100) : 0}%` }} /></span>
              <span className="p-note" style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{s} / {n}</span>
            </div>
            <Link href={`/s/b/${i.id}`} className="p-task p-task-now">
              <span style={{ fontWeight: 500, fontSize: 15 }}>채점하기</span>
              <span style={{ fontWeight: 700, fontSize: 12 }}>{s ? (resume ? `이어서 · ${resume}쪽` : "이어서") : "처음부터"}</span>
            </Link>
            {open.length > 0 && <div className="p-note" style={{ marginTop: 6 }}>숙제</div>}
            {open.map(({ a, total: t, done: d }) => (
              <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
                <span style={{ fontWeight: 500, fontSize: 15 }}>{assignmentTitle(a)}</span>
                <span className="p-stack" style={{ alignItems: "flex-end", gap: 2 }}>
                  <span style={{ fontWeight: 700, fontSize: 12 }}>{day(a.due_on)}</span>
                  <span className="p-note" style={{ fontSize: 12 }}>{d} / {t}</span>
                </span>
              </Link>
            ))}
            {done.length > 0 && (
              <details>
                <summary className="p-note" style={{ cursor: "pointer" }}>제출한 숙제 {done.length}</summary>
                {done.map(({ a, total: t }) => (
                  <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
                    <span style={{ fontWeight: 500, fontSize: 14 }}>{assignmentTitle(a)}</span>
                    <span className="p-note">{t} / {t}</span>
                  </Link>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </main>
  );
}
