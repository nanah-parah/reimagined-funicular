import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import { assignmentTitle, sheetItems, type Assignment } from "@/lib/platform/studentData";
import { shelfFor } from "@/lib/platform/bookShelf";
import { BookCard } from "../../components/BookCard";

export const metadata: Metadata = { title: "교재 · parah maths" };
export const dynamic = "force-dynamic";

type Hw = Assignment & { issue_id: string | null };

const day = (d: string | null) => {
  if (!d) return "마감 없음";
  const [, m, dd] = d.split("-");
  return `${Number(m)}.${Number(dd)}`;
};

// 학생 › 교재: 선생님이 출제한 책(회독마다 한 장)과 그 책에서 받은 숙제.
// 카드는 오늘(내 자리)과 같은 부품(BookCard)을 쓴다(원장 12-13 '한결로').
export default async function StudentBooks() {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const books = await shelfFor(supabase, me.id);
  const ids = books.map((b) => b.id);
  const hwRows = ids.length
    ? await supabase
        .from("assignments")
        .select("id, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, round, issue_id, textbook:textbooks(id, title, subject, part), worksheet:worksheets(id, no, category, form)")
        .in("issue_id", ids)
        .order("created_at", { ascending: false })
        .then((r) => (r.data ?? []) as unknown as Hw[])
    : [];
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
          <span className="p-label">{books.length ? `교재 ${books.length}` : ""}</span>
        </div>
      </section>

      {books.length === 0 && (
        <section style={{ padding: "22px 24px 0" }}>
          <div className="p-empty">
            <span style={{ fontWeight: 500, fontSize: 15 }}>받은 교재 없음</span>
            <span className="p-note">선생님이 교재를 출제하면 이 자리에 놓입니다.</span>
          </div>
        </section>
      )}

      {books.length > 0 && (
        <section className="bk-shelf bk-shelf-wide" style={{ padding: "22px 24px 0" }}>
          {books.map((b) => {
            const mine = hw.filter((h) => h.a.issue_id === b.id);
            const open = mine.filter((h) => h.total === 0 || h.done < h.total);
            const done = mine.filter((h) => h.total > 0 && h.done >= h.total);
            return (
              <BookCard key={b.id} book={b}>
                {mine.length > 0 && (
                  <>
                    <span className="bk-more-h">숙제 {open.length}</span>
                    {open.map(({ a, total: t, done: d }) => (
                      <Link key={a.id} href={`/s/a/${a.id}`} className="bk-hw">
                        <span>{assignmentTitle(a)}</span>
                        <span>{day(a.due_on)}</span>
                        <span>{d} / {t}</span>
                      </Link>
                    ))}
                    {done.length > 0 && (
                      <details className="bk-done">
                        <summary>제출한 숙제 {done.length}</summary>
                        {done.map(({ a, total: t }) => (
                          <Link key={a.id} href={`/s/a/${a.id}`} className="bk-hw">
                            <span>{assignmentTitle(a)}</span>
                            <span />
                            <span>{t} / {t}</span>
                          </Link>
                        ))}
                      </details>
                    )}
                  </>
                )}
              </BookCard>
            );
          })}
        </section>
      )}
    </main>
  );
}
