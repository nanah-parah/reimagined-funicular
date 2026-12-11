import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRowsOr } from "./allRows";

// 과제 한 건에 들어 있는 문항. 교재 번호 범위이거나 학습지 한 장이다.
// 학생 자신의 클라이언트(RLS)로도, 서비스 키 클라이언트로도 부를 수 있다.
export type AssignmentSource = {
  textbook_id: string | null;
  seq_from: string | null;
  seq_to: string | null;
  worksheet_id: string | null;
};

export type AssignedItem = {
  id: string;
  seq: string;
  book_no: string; // 학습지면 "01", "02" … (학습지 번호)
  answer_kind: string;
  parah_code: string;
  label: string; // 리빌드 표지
  step_points: string; // 서술형 단계 배점 4·4·2
};

export async function itemsOfAssignment(db: SupabaseClient, a: AssignmentSource): Promise<AssignedItem[]> {
  if (a.worksheet_id) {
    const { data } = await db
      .from("worksheet_items")
      .select("pos, label, item:items(id, seq, answer_kind, parah_code, step_points)")
      .eq("worksheet_id", a.worksheet_id)
      .order("pos")
      .limit(200);
    type Row = { pos: number; label: string; item: { id: string; seq: string; answer_kind: string; parah_code: string; step_points: string } | null };
    return ((data ?? []) as unknown as Row[])
      .filter((r) => r.item)
      .map((r) => ({ ...r.item!, book_no: String(r.pos).padStart(2, "0"), label: r.label }));
  }
  if (!a.textbook_id || !a.seq_from || !a.seq_to) return [];
  // 단원 하나를 통째로 낸 숙제도 끝까지(한 번에 1000줄 넘게)
  const data = await allRowsOr<Omit<AssignedItem, "label">>(() =>
    db
      .from("items")
      .select("id, seq, book_no, answer_kind, parah_code, step_points")
      .eq("textbook_id", a.textbook_id!)
      .gte("seq", a.seq_from!)
      .lte("seq", a.seq_to!)
      .order("seq")
      .order("id"),
    3000
  );
  return data.map((i) => ({ ...i, label: "" }));
}
