import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { classesOf } from "@/lib/platform/board";
import WorksheetView from "../../../components/worksheet/WorksheetView";

export const metadata: Metadata = { title: "학습지 · parah maths" };
export const dynamic = "force-dynamic";

export default async function TeacherWorksheetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string; sol?: string; part?: string }> }) {
  const me = await requireRole("teacher");
  const { id } = await params;
  const { sent, sol, part } = await searchParams;
  // 자기가 만든 학습지이거나, 담당 반(또는 그 반 학생)에게 나간 학습지만
  const admin = createSupabaseAdmin();
  const [{ data: ws }, mine, { data: asg }] = await Promise.all([
    admin.from("worksheets").select("created_by").eq("id", id).maybeSingle(),
    classesOf(me.id),
    admin.from("assignments").select("class_id, student_id").eq("worksheet_id", id),
  ]);
  if (!ws) notFound();
  const myClasses = new Set(mine.map((k) => k.id));
  let ok = ws.created_by === me.id || (asg ?? []).some((a) => a.class_id && myClasses.has(a.class_id as string));
  if (!ok) {
    const sids = (asg ?? []).map((a) => a.student_id).filter(Boolean) as string[];
    if (sids.length) {
      const { data: d } = await admin.from("student_details").select("class_id").in("student_id", sids);
      ok = (d ?? []).some((r) => r.class_id && myClasses.has(r.class_id as string));
    }
  }
  if (!ok) notFound();
  return <WorksheetView id={id} base="/t/worksheets" sent={sent === "1"} sol={sol === "student" || sol === "teacher" ? sol : null} part={part === "sheet" || part === "sol" ? part : null} />;
}
