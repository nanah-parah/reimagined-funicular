import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import AttendanceDesk from "../../components/AttendanceDesk";

export const metadata: Metadata = { title: "출결 · parah maths" };
export const dynamic = "force-dynamic";

type SP = { day?: string; view?: string; month?: string; ok?: string; err?: string; n?: string; sms?: string; why?: string };

// 출결 — 하루 화면(반마다 등원·하원·결석·메모)과 한 달 표.
export default async function AttendancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("director", "vice");
  return <AttendanceDesk me={me} base="/d" sp={await searchParams} />;
}
