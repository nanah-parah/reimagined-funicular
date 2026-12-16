import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { hubTree } from "@/lib/platform/studentHub";
import { courseOrder, schoolOf } from "@/lib/platform/courses";
import { allRowsOr } from "@/lib/platform/allRows";
import Shelf, { type ShelfBook } from "./Shelf";

export const metadata: Metadata = { title: "교재 · parah maths" };
export const dynamic = "force-dynamic";

type Book = { id: string; title: string; subject: string; part: string; kind: "market" | "own"; layer: string | null };

const NOTE: Record<string, string> = {
  none: "출제할 학생을 한 명 이상 고릅니다.",
  had: "고른 학생은 모두 이미 이 책을 가지고 있습니다. 한 번 더 돌리려면 그 학생의 교재 탭에서 재출제합니다.",
  fail: "처리하지 못했습니다. 잠시 뒤 다시 합니다.",
  gone: "이미 취소된 출제입니다.",
};

// 교재 서가(원장 12-17): 왼쪽 목록과 책 한 권 화면 대신, 모든 책을 표지로 한 면에 늘어놓고 거기서 바로 출제한다.
// 정답 들여오기·채점 시험해 보기는 원장이 화면에서 뺌(12-16). 교재는 검산한 SQL로 들어간다.
export default async function TextbooksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireRole("director", "vice");
  const sp = await searchParams;
  const admin = createSupabaseAdmin();

  const [{ data: booksRaw }, { count: typeCount }, tree, issues] = await Promise.all([
    admin.from("textbooks").select("id, title, subject, part, kind, layer").order("created_at"),
    admin.from("types").select("code", { count: "exact", head: true }),
    hubTree(me),
    allRowsOr<{ id: string; student_id: string; textbook_id: string; round: number }>(() =>
      admin.from("book_issues").select("id, student_id, textbook_id, round").order("round").order("id")
    ),
  ]);
  // 쌍둥이 문항 묶음(층 없는 자체 교재)은 학생에게 쥐여 주는 책이 아니라 서가에 두지 않는다.
  const all = ((booksRaw ?? []) as Book[]).filter((b) => b.kind !== "own" || !!b.layer).sort((a, b) => courseOrder(a.subject, b.subject));

  const counts = new Map<string, number>();
  await Promise.all(
    all.map(async (b) => {
      const { count } = await admin.from("items").select("id", { count: "exact", head: true }).eq("textbook_id", b.id);
      counts.set(b.id, count ?? 0);
    })
  );

  // 책마다 가진 학생 — 학생마다 가장 뒤 회차 하나(round 오름차순이라 뒤가 이긴다)
  const held = new Map<string, Map<string, { student: string; issue: string; round: number }>>();
  for (const r of issues) {
    const m = held.get(r.textbook_id) ?? new Map();
    m.set(r.student_id, { student: r.student_id, issue: r.id, round: r.round });
    held.set(r.textbook_id, m);
  }

  const books: ShelfBook[] = all.map((b) => ({
    id: b.id, title: b.title, subject: b.subject, part: b.part, kind: b.kind, layer: b.layer,
    school: schoolOf(b.subject), items: counts.get(b.id) ?? 0,
    holders: [...(held.get(b.id)?.values() ?? [])],
  }));
  const courses = [...new Set(books.map((b) => b.subject))].sort(courseOrder);
  const classes = tree.map((k) => ({
    id: k.id,
    name: k.name,
    kids: k.students.map((x) => ({ id: x.id, name: x.name, grade: x.grade ?? "", klass: k.id === "none" ? "" : k.name })),
  }));
  const names: Record<string, string> = {};
  for (const k of tree) for (const x of k.students) names[x.id] = x.name;

  const pick = (v: string | undefined, ok: string[]) => (v && ok.includes(v) ? v : "");
  const init = {
    school: pick(sp.school, ["중", "고"]),
    src: pick(sp.src, ["own", "market"]),
    course: pick(sp.course, courses),
    q: (sp.q ?? "").slice(0, 40),
  };

  return (
    <div className="p-desk p-desk-full">
      <Mast
        word="books"
        title="교재"
        note="책 아래 단추로 출제합니다. 숙제·재출제는 학생 › 교재 탭"
        aside={<><Num n={books.filter((b) => b.kind === "own").length} label="자체교재" /><Num n={books.filter((b) => b.kind === "market").length} label="시중교재" /><Num n={typeCount ?? 0} label="유형" /></>}
      />
      <main className="p-main p-shf">
        {sp.ok === "issued" && <p role="status" className="p-flash">{sp.n}명에게 출제했습니다. 숙제는 학생 › 교재 탭에서 냅니다.</p>}
        {sp.ok === "canceled" && <p role="status" className="p-flash">출제를 취소했습니다.</p>}
        {sp.err && NOTE[sp.err] && <p role="alert" className="p-flash" data-k="err">{NOTE[sp.err]}</p>}
        {books.length === 0 ? (
          <div className="p-empty">
            <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>서가가 비어 있습니다</span>
            <span className="p-note">교재 SQL을 실행하면 이 자리에 책이 꽂힙니다.</span>
          </div>
        ) : (
          <Shelf books={books} courses={courses} classes={classes} names={names} init={init} />
        )}
      </main>
    </div>
  );
}
