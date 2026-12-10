import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { reportByToken } from "@/lib/platform/reportData";
import ReportPhone from "../../components/ReportPhone";

export const metadata: Metadata = { title: "학습 보고서 · parah maths", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// 학부모 링크 — 로그인 없이, 원장이 확인하고 연 보고서만.
export default async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await reportByToken(token);
  if (!r) notFound();
  return (
    <main style={{ padding: "16px 12px 40px", background: "var(--glass)", minHeight: "100dvh" }}>
      <ReportPhone name={r.name} ledger={r.ledger} body={r.body} reader={r.reader} />
    </main>
  );
}
