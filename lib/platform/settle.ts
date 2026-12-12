import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { grade, type Verdict } from "./grading";
import { finalKind } from "./essay";

// 채점 대기로 남아 있던 답을 지금 채점기로 다시 판정한다(정답이 있는 것만). 바뀐 판정을 기록하고 돌려준다.
// 풀이 사진만 올린 답(사진 칸, 지금은 쓰지 않음)은 선생님 몫으로 둔다.
export async function settlePending(rows: { id: number; item_id: string; submitted: string; photo_path?: string | null }[]): Promise<Map<number, Verdict>> {
  const out = new Map<number, Verdict>();
  const todo = rows.filter((r) => !r.photo_path && r.submitted && r.submitted !== "(풀이 사진)");
  if (todo.length === 0) return out;
  const admin = createSupabaseAdmin();
  const ids = [...new Set(todo.map((r) => r.item_id))];
  const [{ data: keys }, { data: items }] = await Promise.all([
    admin.from("item_answers").select("item_id, answer").in("item_id", ids),
    admin.from("items").select("id, answer_kind").in("id", ids),
  ]);
  const keyBy = new Map((keys ?? []).map((k) => [k.item_id as string, k.answer as string]));
  const kindBy = new Map((items ?? []).map((i) => [i.id as string, i.answer_kind as string]));
  for (const r of todo) {
    const key = keyBy.get(r.item_id);
    if (!key) continue;
    const v = grade(finalKind(kindBy.get(r.item_id) ?? "", key), key, r.submitted);
    if (v === "pending") continue;
    const { error } = await admin.from("attempts").update({ verdict: v }).eq("id", r.id).eq("verdict", "pending");
    if (!error) out.set(r.id, v);
  }
  return out;
}
