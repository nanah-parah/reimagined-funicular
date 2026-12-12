import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { OmrPage } from "../../../../../components/exams/pages";

export const metadata: Metadata = { title: "OMR 입력 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; s?: string }> }) {
  const me = await requireRole("director", "vice");
  const { id } = await params;
  return <OmrPage me={me} base="/d/exams" prepId={id} sp={await searchParams} />;
}
