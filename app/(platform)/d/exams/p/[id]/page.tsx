import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import PrepDesk from "../../../../components/exams/PrepDesk";

export const metadata: Metadata = { title: "시험 대비 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ all?: string }> }) {
  const me = await requireRole("director", "vice");
  const { id } = await params;
  return <PrepDesk me={me} base="/d/exams" id={id} sp={await searchParams} />;
}
