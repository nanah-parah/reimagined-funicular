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
import { finalKind } from "@/lib/platform/essay";
import { causesOf } from "@/lib/platform/causeData";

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
  if (todo.length === 0) return { error: "제출할 답이 없습니다." };

  // 과제가 이 학생의 것인지: RLS가 걸린 학생 자신의 클라이언트로 읽는다.
  const supabase = await createSupabaseServer();
  const { data: a } = await supabase
    .from("assignments")
    .select("id, textbook_id, seq_from, seq_to, worksheet_id, round")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!a) return { error: "과제를 찾지 못했습니다." };
  // 서술형도 최종 답으로 채점한다(원장 결정 12-11: 풀이 과정은 선생님이 종이로 본다).
  // 몇 회독째인지 — 2회독부터는 1회독 기록과 따로 센다.
  const round = (a.round as number | null) ?? 1;
  // 이 과제에 든 문항만 받는다(교재 범위 또는 학습지).
  const allowed = new Set((await itemsOfAssignment(supabase, a)).map((i) => i.id));

  const res = await gradeAndRecord(me.id, round, allowed, todo);
  if ("error" in res) return res;
  revalidatePath(`/s/a/${assignmentId}`);
  revalidatePath("/s");
  return res;
}

// 서버가 정답을 꺼내 채점하고 기록한다. allowed 에 든 문항만, 그 회독에서 더 놓을 수 있는 문항만 받는다.
async function gradeAndRecord(
  studentId: string,
  round: number,
  allowed: Set<string>,
  todo: { itemId: string; value: string }[]
): Promise<{ placed: Placed[] } | { error: string }> {
  const me = { id: studentId };
  const admin = createSupabaseAdmin();
  const ids = todo.map((e) => e.itemId);
  const [{ data: items }, { data: keys }, { data: past }] = await Promise.all([
    admin.from("items").select("id, answer_kind, step_points").in("id", ids),
    admin.from("item_answers").select("item_id, answer").in("item_id", ids),
    admin.from("attempts").select("item_id, verdict").eq("student_id", me.id).eq("round", round).in("item_id", ids),
  ]);
  const itemBy = new Map((items ?? []).map((i) => [i.id as string, i]));
  const keyBy = new Map((keys ?? []).map((k) => [k.item_id as string, k.answer as string]));
  const pastBy = new Map<string, Verdict[]>();
  for (const p of past ?? []) pastBy.set(p.item_id, [...(pastBy.get(p.item_id) ?? []), p.verdict as Verdict]);

  const rows: { student_id: string; item_id: string; submitted: string; verdict: Verdict; round: number }[] = [];
  const hints = new Map<string, "boundary">();
  for (const e of todo) {
    const it = itemBy.get(e.itemId);
    if (!it || !allowed.has(it.id)) continue;
    if (!canSubmit(itemState(pastBy.get(it.id) ?? []).state)) continue;
    const key = keyBy.get(it.id);
    const value = e.value.trim().slice(0, 200);
    const verdict: Verdict = !key ? "pending" : grade(finalKind(it.answer_kind, key), key, value);
    rows.push({ student_id: me.id, item_id: it.id, submitted: value, verdict, round });
    if (key && verdict === "wrong" && it.answer_kind === "범위" && rangeHint(key, value)) hints.set(it.id, "boundary");
  }
  if (rows.length === 0) return { error: "더 제출할 수 있는 문항이 없습니다." };
  // 오답에는 그 자리에서 원인 후보를 붙인다(오답 경로 사전 대조, 없으면 미상). 가설일 뿐 학생에게는 보내지 않는다.
  const wrongs = rows.filter((r) => r.verdict === "wrong");
  const causes = await causesOf(wrongs.map((r) => ({ item_id: r.item_id, kind: itemBy.get(r.item_id)?.answer_kind ?? "", answer: keyBy.get(r.item_id) ?? "", submitted: r.submitted })));
  const withCause = rows.map((r) => (r.verdict === "wrong" ? { ...r, cause: causes.get(wrongs.indexOf(r)) ?? "" } : r));
  let { error } = await admin.from("attempts").insert(withCause);
  if (error && wrongs.length) ({ error } = await admin.from("attempts").insert(rows)); // 원인 칸이 아직 없을 때
  if (error) return { error: "기록하지 못했습니다. 다시 제출해 주세요." };

  return {
    placed: rows.map((r) => ({ itemId: r.item_id, verdict: r.verdict, ...(hints.has(r.item_id) ? { hint: "boundary" as const } : {}) })),
  };
}

// 숙제 없이 출제받은 교재를 푼다(매쓰플랫 교재 채점). 출제가 이 학생의 것인지, 문항이 그 책의 것인지 확인한다.
export async function placeBookAnswers(
  issueId: string,
  entries: { itemId: string; value: string }[]
): Promise<{ placed: Placed[] } | { error: string }> {
  const me = await requireRole("student");
  const todo = entries.filter((e) => e.value.trim()).slice(0, 100);
  if (todo.length === 0) return { error: "제출할 답이 없습니다." };
  const supabase = await createSupabaseServer();
  const { data: issue } = await supabase.from("book_issues").select("id, textbook_id, round").eq("id", issueId).eq("student_id", me.id).maybeSingle();
  if (!issue) return { error: "출제받은 교재를 찾지 못했습니다." };
  const { data: own } = await supabase
    .from("items")
    .select("id")
    .eq("textbook_id", issue.textbook_id)
    .is("twin_step", null)
    .in("id", todo.map((e) => e.itemId));
  const allowed = new Set((own ?? []).map((i) => i.id as string));
  const res = await gradeAndRecord(me.id, (issue.round as number | null) ?? 1, allowed, todo);
  if ("error" in res) return res;
  revalidatePath(`/s/b/${issueId}`);
  revalidatePath("/s/books");
  return res;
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
  if (!e) return { error: "제출할 답이 없습니다." };

  const admin = createSupabaseAdmin();
  const [{ data: it }, { data: key }] = await Promise.all([
    admin.from("items").select("answer_kind").eq("id", twin.id).single(),
    admin.from("item_answers").select("answer").eq("item_id", twin.id).maybeSingle(),
  ]);
  const value = e.value.trim().slice(0, 200);
  const kind = (it?.answer_kind as string) ?? "수";
  const verdict: Verdict = key ? grade(kind, key.answer as string, value) : "pending";
  const row: { student_id: string; item_id: string; submitted: string; verdict: Verdict; cause?: string } = { student_id: me.id, item_id: twin.id, submitted: value, verdict };
  const cause = verdict === "wrong" ? (await causesOf([{ item_id: twin.id, kind, answer: key!.answer as string, submitted: value }])).get(0) ?? "" : null;
  let { error } = await admin.from("attempts").insert(cause === null ? row : { ...row, cause: cause as string });
  if (error && cause !== null) ({ error } = await admin.from("attempts").insert(row));
  if (error) return { error: "기록하지 못했습니다. 다시 제출해 주세요." };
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

// 서술형 풀이 사진. 휴대폰에서 줄인 JPEG 한 장과 마지막 답(있으면)을 받아 선생님 채점함으로 보낸다.
export async function placePhoto(form: FormData): Promise<{ placed: Placed[] } | { error: string }> {
  const me = await requireRole("student");
  const assignmentId = String(form.get("assignment") ?? "");
  const itemId = String(form.get("item") ?? "");
  const value = String(form.get("value") ?? "").trim().slice(0, 200);
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "사진을 골라 주세요." };
  if (file.size > 4 * 1024 * 1024) return { error: "사진이 너무 큽니다. 다시 찍어 주세요." };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "사진 파일만 올릴 수 있습니다." };

  const supabase = await createSupabaseServer();
  const { data: a } = await supabase.from("assignments").select("id, textbook_id, seq_from, seq_to, worksheet_id, round").eq("id", assignmentId).maybeSingle();
  if (!a) return { error: "과제를 찾지 못했습니다." };
  const round = (a.round as number | null) ?? 1;
  const allowed = new Set((await itemsOfAssignment(supabase, a)).map((i) => i.id));
  if (!allowed.has(itemId)) return { error: "이 과제의 문항이 아닙니다." };

  const admin = createSupabaseAdmin();
  const { data: past } = await admin.from("attempts").select("verdict").eq("student_id", me.id).eq("item_id", itemId).eq("round", round);
  if (!canSubmit(itemState(((past ?? []) as { verdict: Verdict }[]).map((p) => p.verdict)).state)) return { error: "더 제출할 수 없는 문항입니다." };

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${me.id}/${itemId}/${Date.now()}.${ext}`;
  const { error: up } = await admin.storage.from("answer-photos").upload(path, file, { contentType: file.type, upsert: false });
  if (up) return { error: "사진을 올리지 못했습니다. 다시 해 주세요." };
  const { error } = await admin.from("attempts").insert({ student_id: me.id, item_id: itemId, submitted: value || "(풀이 사진)", verdict: "pending", photo_path: path, round });
  if (error) return { error: "기록하지 못했습니다. 다시 제출해 주세요." };
  revalidatePath(`/s/a/${assignmentId}`);
  revalidatePath("/s");
  return { placed: [{ itemId, verdict: "pending" }] };
}
