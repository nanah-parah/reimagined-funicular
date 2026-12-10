"use server";

import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { grade, type Verdict } from "@/lib/platform/grading";

// 학생이 답을 놓는다 → 서버가 정답을 꺼내 값으로 채점하고 기록한다.
// 돌려주는 것은 판정뿐이다. 정답은 어떤 경우에도 응답에 싣지 않는다.
export async function submitAnswer(itemId: string, submitted: string): Promise<{ verdict: Verdict } | { error: string }> {
  const me = await requireRole("student");
  const answer = submitted.slice(0, 200);
  const admin = createSupabaseAdmin();
  const { data: item } = await admin.from("items").select("id, answer_kind").eq("id", itemId).maybeSingle();
  if (!item) return { error: "문항을 찾지 못했습니다." };
  const { data: key } = await admin.from("item_answers").select("answer").eq("item_id", item.id).maybeSingle();
  const verdict: Verdict = key ? grade(item.answer_kind, key.answer, answer) : "pending";
  const { error } = await admin.from("attempts").insert({ student_id: me.id, item_id: item.id, submitted: answer, verdict });
  if (error) return { error: "기록하지 못했습니다. 다시 놓아 주세요." };
  return { verdict };
}
