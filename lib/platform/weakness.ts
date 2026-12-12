import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { allRows, allRowsOr } from "./allRows";
import { GENERIC, weakFrom, type WeakRow as R } from "./cause";

// 반의 약점(원장 12-12): 최근 며칠 동안 그 반 학생들이 처음 답을 틀린 문항을 유형별로 센다.
// 학습지 만들기를 열면 이것으로 초안을 채운다. 선생님은 고치기만 한다.
// 원인 후보는 가장 많이 읽힌 것 하나를 곁들인다(가설이라 이름 옆에 수를 함께 둔다).

export type Weak = { code: string; wrongs: number; students: number; cause: string; causeName: string; causeN: number };
export { weakFrom };

export async function classWeakness(studentIds: string[], days = 7): Promise<Weak[]> {
  if (studentIds.length === 0) return [];
  const admin = createSupabaseAdmin();
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const run = (cols: string) => () =>
    admin
      .from("attempts")
      .select(`student_id, item_id, verdict, created_at, ${cols}items(parah_code)`)
      .in("student_id", studentIds)
      .gte("created_at", since)
      .order("id");
  const rows = await allRows<R>(run("cause, ")).catch(() => allRowsOr<R>(run("")));
  const list = weakFrom(rows);
  const keys = list.filter((w) => w.cause && !w.cause.startsWith("g:"));
  const { data } = keys.length ? await admin.from("type_causes").select("code, key, name").in("code", keys.map((k) => k.code)) : { data: [] };
  const nameBy = new Map(((data ?? []) as { code: string; key: string; name: string }[]).map((c) => [`${c.code} ${c.key}`, c.name]));
  return list.map((w) => ({ ...w, causeName: GENERIC[w.cause]?.name ?? nameBy.get(`${w.code} ${w.cause}`) ?? "" }));
}

// 학습지 쌍둥이를 고를 때: 반의 원인 후보가 든 쌍둥이를 먼저(유형마다 key 하나)
export async function trapPrefer(causeOf: Map<string, string>, itemIds: string[]): Promise<Set<string>> {
  const want = [...causeOf.values()].filter((c) => c && !c.startsWith("g:"));
  if (!want.length || !itemIds.length) return new Set();
  const admin = createSupabaseAdmin();
  const out = new Set<string>();
  for (let i = 0; i < itemIds.length; i += 300) {
    const { data, error } = await admin.from("item_traps").select("item_id, cause").in("item_id", itemIds.slice(i, i + 300)).in("cause", want);
    if (error) return out;
    for (const t of (data ?? []) as { item_id: string; cause: string }[]) out.add(`${t.item_id} ${t.cause}`);
  }
  return out;
}
