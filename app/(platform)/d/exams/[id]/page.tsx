import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { ExamEditPage } from "../../../components/exams/pages";

export const metadata: Metadata = { title: "기출 고치기 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  await requireRole("director", "vice");
  const { id } = await params;
  const sp = await searchParams;
  return <ExamEditPage base="/d/exams" id={id} ok={!!sp.ok} />;
}
