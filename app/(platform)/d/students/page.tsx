import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import StudentsDesk from "../../components/StudentsDesk";

export const metadata: Metadata = { title: "Students · parah maths" };
export const dynamic = "force-dynamic";

type SP = { s?: string; c?: string; tab?: string; day?: string; src?: string };

// 사람 먼저 — 반 나무에서 학생을 고르고, 그 학생의 탭 여섯(매쓰플랫 「수업」 순서).
export default async function StudentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("director", "vice");
  const sp = await searchParams;
  return <StudentsDesk me={me} base="/d" sp={sp} />;
}
