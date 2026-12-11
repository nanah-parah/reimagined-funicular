import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Audience } from "./solution";

// 해설 읽기 — 서비스 키로. 누가 무엇을 볼지는 부르는 화면이 정한다
// (선생님용은 선생님 화면에서만, 학생용은 그 문항이 끝난 학생에게만).
export async function solutionsFor(itemIds: string[], audience: Audience): Promise<Map<string, string>> {
  if (itemIds.length === 0) return new Map();
  const { data, error } = await createSupabaseAdmin().from("item_solutions").select("item_id, student, teacher").in("item_id", itemIds);
  if (error) return new Map(); // SQL 실행 전
  return new Map(
    ((data ?? []) as { item_id: string; student: string; teacher: string }[])
      .map((r) => [r.item_id, (r[audience] ?? "").trim()] as const)
      .filter(([, body]) => body)
  );
}
