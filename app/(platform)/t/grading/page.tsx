import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import GradingDesk from "../../components/GradingDesk";

export const metadata: Metadata = { title: "채점함 · parah maths" };
export const dynamic = "force-dynamic";

export default async function TeacherGrading({ searchParams }: { searchParams: Promise<{ a?: string; tab?: string; error?: string; done?: string }> }) {
  const me = await requireRole("teacher");
  return <GradingDesk me={me} base="/t/grading" sp={await searchParams} />;
}
