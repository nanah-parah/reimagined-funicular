import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import Builder from "../../components/worksheet/Builder";

export const metadata: Metadata = { title: "학습지 만들기 · parah maths" };
export const dynamic = "force-dynamic";

export default async function WorksheetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireRole("director", "vice");
  return <Builder me={me} sp={await searchParams} base="/d/worksheets" />;
}
