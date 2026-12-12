import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import { allRowsOr } from "@/lib/platform/allRows";
import { sheetFromList } from "@/lib/platform/studentData";
import AnswerSheet from "../../a/[id]/AnswerSheet";
import "katex/dist/katex.min.css";
import { studentSolutionsFor } from "@/lib/platform/solutionData";
import { solutionHtml } from "@/lib/platform/solution";

export const metadata: Metadata = { title: "교재 풀기 · parah maths" };
export const dynamic = "force-dynamic";

type Row = { id: string; seq: string; book_no: string; answer_kind: string; step_points: string | null; part: string; page: number | null };
type Block = { key: string; label: string; unit: string; items: Row[] };

// 쪽 정보가 있으면 쪽마다, 없으면 단원 안에서 열 문항씩 한 묶음
function blocksOf(rows: Row[]): Block[] {
  const out: Block[] = [];
  const paged = rows.length > 0 && rows.every((r) => r.page != null);
  for (const r of rows) {
    const unit = r.part || "";
    const last = out[out.length - 1];
    if (paged) {
      const key = `p${r.page}`;
      if (last?.key === key) last.items.push(r);
      else out.push({ key, label: `${r.page}쪽`, unit, items: [r] });
    } else if (last && last.unit === unit && last.items.length < 10) last.items.push(r);
    else out.push({ key: `b${out.length + 1}`, label: "", unit, items: [r] });
  }
  for (const b of out) if (!b.label) b.label = `${b.items[0].book_no || b.items[0].seq}–${b.items[b.items.length - 1].book_no || b.items[b.items.length - 1].seq}`;
  return out;
}

// 학생 › 교재 › 책: 쪽을 골라 그 쪽 번호에 답을 넣으면 바로 채점(매쓰플랫 교재 채점)
export default async function BookSolve({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const { data: issue } = await supabase
    .from("book_issues")
    .select("id, round, textbook:textbooks(id, title, subject)")
    .eq("id", id)
    .eq("student_id", me.id)
    .maybeSingle();
  const book = (issue?.textbook ?? null) as unknown as { id: string; title: string; subject: string } | null;
  if (!issue || !book) notFound();
  const round = (issue.round as number | null) ?? 1;

  const rows = await allRowsOr<Row>(() =>
    supabase.from("items").select("id, seq, book_no, answer_kind, step_points, part, page").eq("textbook_id", book.id).is("twin_step", null).order("seq").order("id")
  );
  rows.sort((a, b) => a.seq.localeCompare(b.seq, "ko", { numeric: true }));
  const blocks = blocksOf(rows);

  // 이 회독에 답을 놓은 문항(쪽마다 남은 문항 표시)
  const allTried = new Set(
    (await allRowsOr<{ item_id: string; items: { textbook_id: string } | null }>(() =>
      supabase.from("attempts").select("item_id, items!inner(textbook_id)").eq("student_id", me.id).eq("round", round).eq("items.textbook_id", book.id).order("id")
    )).map((t) => t.item_id)
  );

  const firstOpen = blocks.find((b) => b.items.some((i) => !allTried.has(i.id)));
  const cur = blocks.find((b) => b.key === k) ?? firstOpen ?? blocks[0];
  const idx = cur ? blocks.indexOf(cur) : -1;
  // 한 쪽이 한 묶음(STEP1 등)이면 번호만 보이고 묶음 이름은 제목 옆에
  const heads = cur ? [...new Set(cur.items.map((i) => (i.book_no.match(/^(.*\S)\s+\S+$/)?.[1] ?? "")))] : [];
  const head = heads.length === 1 ? heads[0] : "";
  const shown = cur ? cur.items.map((i) => (head ? { ...i, book_no: i.book_no.slice(head.length).trim() } : i)) : [];
  const items = cur ? await sheetFromList(shown, me.id, round) : [];
  const finished = items.filter((i) => i.state === "correct" || i.state === "wrong");
  const sols = await studentSolutionsFor(finished.map((i) => i.id));
  const units = [...new Set(blocks.map((b) => b.unit))];
  const unitNow = cur?.unit ?? "";

  return (
    <main style={{ paddingBottom: 24 }}>
      <div className="p-backline">
        <Link href="/s/books" className="p-note" style={{ fontSize: 13 }}>← 교재</Link>
      </div>
      <section className="p-stack" style={{ padding: "16px 24px 8px", gap: 2 }}>
        <span className="p-note">{[book.title, book.subject, round > 1 ? `${round}회독` : ""].filter(Boolean).join(" · ")}</span>
        <h1 style={{ fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>{cur ? cur.label : "문항 없음"}</h1>
        {unitNow || head ? <span className="p-note">{[unitNow, head].filter(Boolean).join(" · ")}</span> : null}
      </section>

      {blocks.length > 0 && (
        <nav className="s-pages" aria-label="쪽 고르기">
          <div className="s-pages-units">
            {units.map((u) => {
              const first = blocks.find((b) => b.unit === u)!;
              return (
                <Link key={u} href={`/s/b/${id}?k=${first.key}`} aria-current={u === unitNow ? "true" : undefined}>
                  {u.replace(/^\d+\s*/, "") || u}
                </Link>
              );
            })}
          </div>
          <div className="s-pages-row">
            {blocks.filter((b) => b.unit === unitNow).map((b) => {
              const left = b.items.filter((i) => !allTried.has(i.id)).length;
              return (
                <Link key={b.key} href={`/s/b/${id}?k=${b.key}`} aria-current={b.key === cur?.key ? "page" : undefined} data-done={left === 0 ? "" : undefined}>
                  {b.label.replace("쪽", "")}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {cur ? <AnswerSheet key={cur.key} bookIssueId={id} items={items} /> : null}

      <div className="s-pages-step">
        {idx > 0 ? <Link href={`/s/b/${id}?k=${blocks[idx - 1].key}`}>← {blocks[idx - 1].label}</Link> : <span />}
        {idx >= 0 && idx < blocks.length - 1 ? <Link href={`/s/b/${id}?k=${blocks[idx + 1].key}`}>{blocks[idx + 1].label} →</Link> : <span />}
      </div>

      {sols.size > 0 ? (
        <section className="p-stack s-sols" style={{ padding: "8px 24px 32px", gap: 0 }}>
          <h2 className="p-kicker">해설 · 끝난 문항</h2>
          {finished.filter((i) => sols.has(i.id)).map((i) => (
            <details key={i.id} className="s-sol">
              <summary>
                <b>{i.book_no || i.seq}</b>
                <span data-s={i.state}>{i.state === "correct" ? "맞음" : "넘김"}</span>
                <em>해설 보기</em>
              </summary>
              <div className="s-sol-body" dangerouslySetInnerHTML={{ __html: solutionHtml(sols.get(i.id)!) }} />
            </details>
          ))}
        </section>
      ) : null}
    </main>
  );
}
