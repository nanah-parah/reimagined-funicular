import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import Builder from "../../components/worksheet/Builder";

export const metadata: Metadata = { title: "학습지 만들기 · parah maths" };
export const dynamic = "force-dynamic";

// 강사도 같은 화면. 받는 사람은 담당 반과 그 반 학생만 보인다.
export default async function TeacherWorksheetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireRole("teacher");
  return <Builder me={me} sp={await searchParams} base="/t/worksheets" />;
}
