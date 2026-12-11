import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/platform/session";
import { assignmentTitle, bookLabel, myAssignments, sheetItems } from "@/lib/platform/studentData";
import AnswerSheet from "./AnswerSheet";
import "katex/dist/katex.min.css";
import { studentSolutionsFor } from "@/lib/platform/solutionData";
import { solutionHtml } from "@/lib/platform/solution";

export const metadata: Metadata = { title: "답 놓기 · parah maths" };
export const dynamic = "force-dynamic";
// 풀이 사진을 올린 뒤 Claude 1차 채점이 응답 뒤에서 돈다(after). 그 시간까지 넉넉히.
export const maxDuration = 120;

export default async function AnswerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const a = (await myAssignments()).find((x) => x.id === id);
  if (!a) notFound();
  const items = await sheetItems(a, me.id);
  // 학생용 해설은 끝난 문항만 — 맞혔거나 두 번 틀려 넘긴 문항
  const finished = items.filter((i) => i.state === "correct" || i.state === "wrong");
  const sols = await studentSolutionsFor(finished.map((i) => i.id));

  return (
    <main>
      <div className="p-backline">
        <Link href="/s" className="p-note" style={{ fontSize: 13 }}>← 오늘</Link>
      </div>
      <section className="p-stack" style={{ padding: "16px 24px 12px", gap: 2 }}>
        <span className="p-note">{bookLabel(a)}</span>
        <h1 style={{ fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>{assignmentTitle(a)}</h1>
      </section>
      <AnswerSheet assignmentId={a.id} items={items} />
      {sols.size > 0 ? (
        <section className="p-stack s-sols" style={{ padding: "8px 24px 32px", gap: 0 }}>
          <h2 className="p-kicker">해설 · 끝난 문항</h2>
          {finished.filter((i) => sols.has(i.id)).map((i) => (
            <details key={i.id} className="s-sol">
              <summary>
                <b>{a.worksheet ? `${String(items.indexOf(i) + 1).padStart(2, "0")}번` : i.book_no || i.seq}</b>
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
