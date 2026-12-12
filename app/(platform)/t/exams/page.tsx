import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import ExamsHome from "../../components/exams/ExamsHome";

export const metadata: Metadata = { title: "학교 기출 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ g?: string; err?: string }> }) {
  const me = await requireRole("teacher");
  return <ExamsHome me={me} base="/t/exams" sp={await searchParams} />;
}
