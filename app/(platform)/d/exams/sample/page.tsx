import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { SamplePage } from "../../../components/exams/pages";

export const metadata: Metadata = { title: "견본 성적표 · parah maths" };

export default async function Page() {
  await requireRole("director", "vice");
  return <SamplePage base="/d/exams" />;
}
