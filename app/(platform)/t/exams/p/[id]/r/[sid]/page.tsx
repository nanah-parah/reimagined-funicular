import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { ReportPage } from "../../../../../../components/exams/pages";

export const metadata: Metadata = { title: "성적표 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const me = await requireRole("teacher");
  const { id, sid } = await params;
  return <ReportPage me={me} base="/t/exams" prepId={id} studentId={sid} />;
}
