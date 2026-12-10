import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { seqCandidates } from "./library";
import { volumeOf } from "@/lib/platform/books";

// 서재 자료 — 서비스 키로 읽는다. 학생에게 보일지는 부르는 화면이 정한다(답을 놓은 뒤에만).

export type Found = { id: string; seq: string; book_no: string; textbook_id: string; title: string; part: string };
export type Video = { id: string; item_id: string; url: string; seconds: number | null; page: string; note: string; created_at: string; created_by: string | null };

export async function findItem(bookId: string, no: string): Promise<Found | null> {
  const cands = seqCandidates(no);
  if (!bookId || cands.length === 0) return null;
  const admin = createSupabaseAdmin();
  const sel = "id, seq, book_no, textbook_id, part, textbooks(title, part, subject)";
  let { data } = await admin.from("items").select(sel).eq("textbook_id", bookId).in("seq", cands).limit(1);
  if (!data?.length) ({ data } = await admin.from("items").select(sel).eq("textbook_id", bookId).eq("book_no", no.trim()).limit(1));
  const r = (data ?? [])[0] as unknown as { id: string; seq: string; book_no: string; textbook_id: string; part: string; textbooks: { title: string; part: string; subject: string } | null } | undefined;
  return r ? { id: r.id, seq: r.seq, book_no: r.book_no, textbook_id: r.textbook_id, title: r.textbooks?.title ?? "", part: r.part || volumeOf(r.textbooks) } : null;
}

export async function videoFor(itemId: string): Promise<Video | null> {
  const { data } = await createSupabaseAdmin().from("videos").select("*").eq("item_id", itemId).order("created_at", { ascending: false }).limit(1);
  return ((data ?? [])[0] as Video | undefined) ?? null;
}

export type ItemLabel = { title: string; no: string };
export async function itemLabels(ids: string[]): Promise<Map<string, ItemLabel>> {
  if (ids.length === 0) return new Map();
  const { data } = await createSupabaseAdmin().from("items").select("id, seq, book_no, textbooks(title)").in("id", ids);
  type R = { id: string; seq: string; book_no: string; textbooks: { title: string } | null };
  return new Map(((data ?? []) as unknown as R[]).map((r) => [r.id, { title: r.textbooks?.title ?? "", no: r.book_no || r.seq }]));
}
