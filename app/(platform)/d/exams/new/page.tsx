import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { ExamEditPage } from "../../../components/exams/pages";

export const metadata: Metadata = { title: "기출 등록 · parah maths" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireRole("director", "vice");
  return <ExamEditPage base="/d/exams" />;
}
