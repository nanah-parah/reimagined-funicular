import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import WorksheetView from "../../../components/worksheet/WorksheetView";

export const metadata: Metadata = { title: "학습지 · parah maths" };
export const dynamic = "force-dynamic";

export default async function WorksheetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string; sol?: string; part?: string }> }) {
  await requireRole("director", "vice");
  const { id } = await params;
  const { sent, sol, part } = await searchParams;
  return <WorksheetView id={id} base="/d/worksheets" sent={sent === "1"} sol={sol === "student" || sol === "teacher" ? sol : null} part={part === "sheet" || part === "sol" ? part : null} />;
}
