import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/platform/session";
import { bookLabel, myAssignments, sheetItems } from "@/lib/platform/studentData";
import AnswerSheet from "./AnswerSheet";

export const metadata: Metadata = { title: "답 놓기 · parah maths" };
export const dynamic = "force-dynamic";

export default async function AnswerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = (await getMe())!;
  const a = (await myAssignments()).find((x) => x.id === id);
  if (!a) notFound();
  const items = await sheetItems(a, me.id);

  return (
    <main>
      <div className="p-backline">
        <Link href="/s" className="p-note" style={{ fontSize: 13 }}>← 오늘</Link>
      </div>
      <section className="p-stack" style={{ padding: "16px 24px 12px", gap: 2 }}>
        <span className="p-note">{bookLabel(a)}</span>
        <h1 style={{ fontFamily: "var(--serif)", fontWeight: 600, fontSize: 22 }}>{a.title || `${a.seq_from}–${a.seq_to}번`}</h1>
      </section>
      <AnswerSheet assignmentId={a.id} items={items} />
    </main>
  );
}
