import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import GradingDesk from "../../components/GradingDesk";

export const metadata: Metadata = { title: "채점함 · parah maths" };
export const dynamic = "force-dynamic";
// 풀이 사진을 올린 뒤 Claude 1차 채점이 응답 뒤에서 돈다(after). 그 시간까지 넉넉히.
export const maxDuration = 120;

export default async function DirectorGrading({ searchParams }: { searchParams: Promise<{ a?: string; tab?: string; error?: string; done?: string }> }) {
  const me = await requireRole("director", "vice");
  return <GradingDesk me={me} base="/d/grading" sp={await searchParams} />;
}
