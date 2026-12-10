import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import LibraryDesk from "../../components/LibraryDesk";

export const metadata: Metadata = { title: "서재 · parah maths" };
export const dynamic = "force-dynamic";

export default async function DirectorLibrary({ searchParams }: { searchParams: Promise<{ error?: string; added?: string }> }) {
  const me = await requireRole("director", "vice");
  const { error, added } = await searchParams;
  return <LibraryDesk me={me} error={error} added={added} />;
}
