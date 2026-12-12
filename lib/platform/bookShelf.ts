import type { SupabaseClient } from "@supabase/supabase-js";
import { allRowsOr } from "@/lib/platform/allRows";
import { spineTone } from "@/lib/platform/bookSpine";

// 학생에게 출제된 교재 카드 한 장의 내용. 오늘(내 자리)과 교재 메뉴가 같은 값을 쓴다(원장 12-13 '한결로').
export type ShelfBook = {
  id: string; // book_issues.id
  textbookId: string;
  title: string;
  subject: string;
  round: number;
  done: number; // 이 회독에서 답을 넣은 문항(쌍둥이 빼고)
  total: number;
  resume: number | null; // 이어 풀 쪽: 아직 답을 넣지 않은 문항이 있는 첫 쪽(쪽 정보가 다 있을 때만)
};

type Issue = { id: string; round: number; textbook: { id: string; title: string; subject: string } | null };

export async function shelfFor(supabase: SupabaseClient, studentId: string): Promise<ShelfBook[]> {
  const { data: issueRows } = await supabase
    .from("book_issues")
    .select("id, round, textbook:textbooks(id, title, subject)")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });
  const issues = ((issueRows ?? []) as unknown as Issue[]).filter((i) => i.textbook);
  const bookIds = [...new Set(issues.map((i) => i.textbook!.id))];
  if (!bookIds.length) return [];
  const [pages, tries] = await Promise.all([
    Promise.all(
      bookIds.map(async (b) => {
        const rows = await allRowsOr<{ id: string; seq: string; page: number | null }>(() =>
          supabase.from("items").select("id, seq, page").eq("textbook_id", b).is("twin_step", null).order("seq").order("id")
        );
        rows.sort((x, y) => x.seq.localeCompare(y.seq, "ko", { numeric: true }));
        return [b, rows] as const;
      })
    ),
    allRowsOr<{ item_id: string; round: number | null; items: { textbook_id: string } | null }>(() =>
      supabase.from("attempts").select("item_id, round, items!inner(textbook_id)").eq("student_id", studentId).in("items.textbook_id", bookIds).order("id")
    ),
  ]);
  const pagesOf = new Map(pages);
  const solved = new Map<string, Set<string>>();
  for (const t of tries) {
    const k = `${t.items?.textbook_id}:${t.round ?? 1}`;
    if (!solved.has(k)) solved.set(k, new Set());
    solved.get(k)!.add(t.item_id);
  }
  const books = issues.map((i) => {
    const b = i.textbook!;
    const rows = pagesOf.get(b.id) ?? [];
    const tried = solved.get(`${b.id}:${i.round}`);
    const resume = rows.length && rows.every((r) => r.page != null) ? rows.find((r) => !tried?.has(r.id))?.page ?? null : null;
    return { id: i.id, textbookId: b.id, title: b.title, subject: b.subject, round: i.round, done: tried?.size ?? 0, total: rows.length, resume };
  });
  return books.sort((a, b) => spineTone(a.title) - spineTone(b.title) || a.round - b.round); // 서가: 옅은 책등부터 짙은 책등으로
}
