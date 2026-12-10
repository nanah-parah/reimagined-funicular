"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/platform/session";
import { grade, type Verdict } from "@/lib/platform/grading";
import { rangeHint } from "@/lib/platform/range";
import { canSubmit, itemState } from "@/lib/platform/progress";
import { itemsOfAssignment } from "@/lib/platform/assignmentItems";
import { myLadders } from "@/lib/platform/rebuildData";
import { currentTwin } from "@/lib/platform/rebuild";

// hint: 범위 답이 끝값 포함만 다를 때 "boundary". 정답의 값은 담지 않는다.
export type Placed = { itemId: string; verdict: Verdict; hint?: "boundary" };

// 학생이 답을 놓는다. 서버가 정답을 꺼내 값으로 채점하고 기록한다.
// 돌려주는 것은 판정뿐이다. 정답은 어떤 경우에도 응답에 싣지 않는다.
export async function placeAnswers(
  assignmentId: string,
  entries: { itemId: string; value: string }[]
): Promise<{ placed: Placed[] } | { error: string }> {
  const me = await requireRole("student");
  const todo = entries.filter((e) => e.value.trim()).slice(0, 100);
  if (todo.length === 0) return { error: "놓을 답이 없습니다." };

  // 과제가 이 학생의 것인지: RLS가 걸린 학생 자신의 클라이언트로 읽는다.
  const supabase = await createSupabaseServer();
  const { data: a } = await supabase
    .from("assignments")
    .select("id, textbook_id, seq_from, seq_to, worksheet_id")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!a) return { error: "과제를 찾지 못했습니다." };
  // 이 과제에 든 문항만 받는다(교재 범위 또는 학습지).
  const allowed = new Set((await itemsOfAssignment(supabase, a)).map((i) => i.id));

  const admin = createSupabaseAdmin();
  const ids = todo.map((e) => e.itemId);
  const [{ data: items }, { data: keys }, { data: past }] = await Promise.all([
    admin.from("items").select("id, answer_kind").in("id", ids),
    admin.from("item_answers").select("item_id, answer").in("item_id", ids),
    admin.from("attempts").select("item_id, verdict").eq("student_id", me.id).in("item_id", ids),
  ]);
  const itemBy = new Map((items ?? []).map((i) => [i.id as string, i]));
  const keyBy = new Map((keys ?? []).map((k) => [k.item_id as string, k.answer as string]));
  const pastBy = new Map<string, Verdict[]>();
  for (const p of past ?? []) pastBy.set(p.item_id, [...(pastBy.get(p.item_id) ?? []), p.verdict as Verdict]);

  const rows: { student_id: string; item_id: string; submitted: string; verdict: Verdict }[] = [];
  const hints = new Map<string, "boundary">();
  for (const e of todo) {
    const it = itemBy.get(e.itemId);
    if (!it || !allowed.has(it.id)) continue;
    if (!canSubmit(itemState(pastBy.get(it.id) ?? []).state)) continue;
    const key = keyBy.get(it.id);
    const value = e.value.trim().slice(0, 200);
    const verdict: Verdict = key ? grade(it.answer_kind, key, value) : "pending";
    rows.push({ student_id: me.id, item_id: it.id, submitted: value, verdict });
    if (key && verdict === "wrong" && it.answer_kind === "범위" && rangeHint(key, value)) hints.set(it.id, "boundary");
  }
  if (rows.length === 0) return { error: "더 놓을 수 있는 문항이 없습니다." };
  const { error } = await admin.from("attempts").insert(rows);
  if (error) return { error: "기록하지 못했습니다. 다시 놓아 주세요." };

  revalidatePath(`/s/a/${assignmentId}`);
  revalidatePath("/s");
  return {
    placed: rows.map((r) => ({ itemId: r.item_id, verdict: r.verdict, ...(hints.has(r.item_id) ? { hint: "boundary" as const } : {}) })),
  };
}

// 오답 다시 풀기: 계단의 지금 단계 쌍둥이에만 답을 받는다. 서버가 계단을 다시 세워 확인한다.
export async function placeRebuild(
  code: string,
  entries: { itemId: string; value: string }[]
): Promise<{ placed: Placed[] } | { error: string }> {
  const me = await requireRole("student");
  const view = (await myLadders(me.id)).find((v) => v.ladder.code === code);
  const twin = view ? currentTwin(view.ladder) : null;
  if (!twin) return { error: "지금 풀 단계가 없습니다." };
  const e = entries.find((x) => x.itemId === twin.id && x.value.trim());
  if (!e) return { error: "놓을 답이 없습니다." };

  const admin = createSupabaseAdmin();
  const [{ data: it }, { data: key }] = await Promise.all([
    admin.from("items").select("answer_kind").eq("id", twin.id).single(),
    admin.from("item_answers").select("answer").eq("item_id", twin.id).maybeSingle(),
  ]);
  const value = e.value.trim().slice(0, 200);
  const kind = (it?.answer_kind as string) ?? "수";
  const verdict: Verdict = key ? grade(kind, key.answer as string, value) : "pending";
  const { error } = await admin.from("attempts").insert({ student_id: me.id, item_id: twin.id, submitted: value, verdict });
  if (error) return { error: "기록하지 못했습니다. 다시 놓아 주세요." };
  const hint = key && verdict === "wrong" && kind === "범위" && rangeHint(key.answer as string, value) ? ("boundary" as const) : undefined;

  revalidatePath("/s/rebuild");
  revalidatePath(`/s/rebuild/${code}`);
  return { placed: [{ itemId: twin.id, verdict, ...(hint ? { hint } : {}) }] };
}

// 서재: '이 문제 설명해 주세요'. 요청은 선생님께만 보이고, 학생 이름은 다른 학생에게 보이지 않는다.
export async function requestVideoAction(form: FormData) {
  const me = await requireRole("student");
  const itemId = String(form.get("item") ?? "");
  const back = String(form.get("back") ?? "/s/library");
  const admin = createSupabaseAdmin();
  const { data: it } = await admin.from("items").select("id").eq("id", itemId).maybeSingle();
  if (it) await admin.from("video_requests").upsert({ item_id: itemId, student_id: me.id }, { onConflict: "item_id,student_id", ignoreDuplicates: true });
  revalidatePath("/s/library");
  redirect(back.startsWith("/s/library") ? `${back}${back.includes("?") ? "&" : "?"}asked=1` : "/s/library");
}
