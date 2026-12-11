import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import GradingDesk from "../../components/GradingDesk";

export const metadata: Metadata = { title: "채점함 · parah maths" };
export const dynamic = "force-dynamic";

export default async function DirectorGrading({ searchParams }: { searchParams: Promise<{ a?: string; tab?: string; error?: string; done?: string }> }) {
  const me = await requireRole("director", "vice");
  return <GradingDesk me={me} base="/d/grading" sp={await searchParams} />;
}
