"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { gradableStudents } from "@/lib/platform/gradingDesk";
import { clampScores, essayVerdict, isEssay, joinScores, parseSteps, total } from "@/lib/platform/essay";
import type { Verdict } from "@/lib/platform/grading";
import { firstPass } from "@/lib/platform/essayAi";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// 채점 완료 — 판정(또는 단계 점수), 어디서 틀렸나, 학생에게 남기는 한 줄.
export async function gradeAttemptAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const base = me.role === "teacher" ? "/t/grading" : "/d/grading";
  const id = Number(s(form, "id"));
  const admin = createSupabaseAdmin();
  const { data: a } = await admin.from("attempts").select("id, student_id, item_id, items(answer_kind, step_points, parah_code)").eq("id", id).maybeSingle();
  const students = await gradableStudents(me);
  if (!a || (students && !students.includes(a.student_id as string))) redirect(`${base}?error=${encodeURIComponent("채점할 수 없는 답입니다.")}`);

  const it = (a as unknown as { items: { answer_kind: string; step_points: string; parah_code: string } | null }).items;
  const steps = parseSteps(it?.step_points);
  const chosen = (s(form, "verdict") || "pending") as Verdict;
  let verdict: Verdict = chosen === "correct" ? "correct" : "wrong";
  let score: number | null = null;
  let stepScores = "";
  if (isEssay(it?.answer_kind ?? "", it?.step_points) && steps.length) {
    const given = clampScores(steps, steps.map((_, i) => Number(s(form, `s${i}`))));
    verdict = essayVerdict(steps, given, chosen);
    score = total(given);
    stepScores = joinScores(given);
  }

  // 어디서 — 고른 경로, 또는 새로 적은 경로(유형의 오답 경로 사전에 더한다)
  const fresh = s(form, "new_path").replace(/\//g, "·").slice(0, 120);
  const path = verdict === "correct" ? "" : fresh || s(form, "path");
  if (fresh && it?.parah_code && verdict !== "correct") {
    const { data: t } = await admin.from("types").select("wrong_paths").eq("code", it.parah_code).maybeSingle();
    const list = ((t?.wrong_paths as string) ?? "").split("/").map((p) => p.trim()).filter(Boolean);
    if (t && !list.includes(fresh)) await admin.from("types").update({ wrong_paths: [...list, fresh].join(" / "), updated_at: new Date().toISOString() }).eq("code", it.parah_code);
  }

  const { error } = await admin
    .from("attempts")
    .update({ verdict, score, step_scores: stepScores, wrong_path: path, comment: s(form, "comment").slice(0, 200), graded_by: me.id, graded_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect(`${base}?a=${id}&error=${encodeURIComponent(`채점을 저장하지 못했습니다. ${error.message}`)}`);

  revalidatePath(base);
  revalidatePath("/s");
  // 다음 채점 전 답으로
  const next = s(form, "next");
  redirect(next ? `${base}?a=${next}` : `${base}?done=1`);
}

// Claude에게 이 사진을 다시 읽힌다(키를 넣기 전에 올라온 사진, 실패한 것).
export async function rerunAiAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const base = me.role === "teacher" ? "/t/grading" : "/d/grading";
  const id = Number(s(form, "id"));
  const admin = createSupabaseAdmin();
  const { data: a } = await admin.from("attempts").select("id, student_id, photo_path").eq("id", id).maybeSingle();
  const students = await gradableStudents(me);
  if (!a?.photo_path || (students && !students.includes(a.student_id as string))) redirect(`${base}?error=${encodeURIComponent("다시 읽힐 수 없는 답입니다.")}`);
  await firstPass(id);
  revalidatePath(base);
  redirect(`${base}?a=${id}`);
}
