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

// 학생에게 보이는 해설: 학생용 한 벌만.
// 끝난 문항(맞힘·두 번 놓침·채점 끝난 서술형)만 넘기는 것은 부르는 화면이 한다.
export async function studentSolutionsFor(itemIds: string[]): Promise<Map<string, string>> {
  // 시중교재도 parah가 새로 쓴 해설만 싣는다(원장 12-12, 출판사 해설은 옮기지 않음). 그래서 교재 종류로 거르지 않는다.
  return solutionsFor(itemIds, "student");
}
