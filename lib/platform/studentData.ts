import "server-only";
import { createSupabaseServer } from "@/lib/supabase/server";
import type { Verdict } from "./grading";
import { itemState, type ItemState } from "./progress";

export type Assignment = {
  id: string;
  title: string;
  seq_from: string;
  seq_to: string;
  due_on: string | null;
  textbook: { id: string; title: string; subject: string; part: string };
};

export type SheetItem = {
  id: string;
  seq: string;
  book_no: string;
  answer_kind: string;
  state: ItemState;
  tries: number;
  last: string; // 마지막으로 놓은 답(학생 자신의 것)
};

// 학생이 받은 과제. RLS가 자기 반·자기 과제만 돌려준다.
export async function myAssignments(): Promise<Assignment[]> {
  const supabase = await createSupabaseServer();
  const { data } = await supabase
    .from("assignments")
    .select("id, title, seq_from, seq_to, due_on, textbook:textbooks(id, title, subject, part)")
    .order("due_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(30);
  return (data ?? []) as unknown as Assignment[];
}

export async function sheetItems(a: Assignment, studentId: string): Promise<SheetItem[]> {
  const supabase = await createSupabaseServer();
  const { data: items } = await supabase
    .from("items")
    .select("id, seq, book_no, answer_kind")
    .eq("textbook_id", a.textbook.id)
    .gte("seq", a.seq_from)
    .lte("seq", a.seq_to)
    .order("seq")
    .limit(300);
  const list = items ?? [];
  if (list.length === 0) return [];
  const { data: attempts } = await supabase
    .from("attempts")
    .select("item_id, verdict, submitted, created_at")
    .eq("student_id", studentId)
    .in("item_id", list.map((i) => i.id))
    .order("created_at");
  const by = new Map<string, { v: Verdict[]; last: string }>();
  for (const t of attempts ?? []) {
    const e = by.get(t.item_id) ?? { v: [], last: "" };
    e.v.push(t.verdict as Verdict);
    e.last = t.submitted;
    by.set(t.item_id, e);
  }
  return list.map((i) => {
    const e = by.get(i.id);
    const s = itemState(e?.v ?? []);
    return { ...i, state: s.state, tries: s.tries, last: e?.last ?? "" };
  });
}

export function bookLabel(a: Assignment) {
  return [a.textbook.title, a.textbook.part].filter(Boolean).join(" · ");
}
