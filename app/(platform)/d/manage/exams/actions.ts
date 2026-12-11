"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { ROLE_LABEL } from "@/lib/platform/accounts";
import { TERMS } from "@/lib/platform/cheer";

// 학교별 시험기간 — 원장·부원장이 적고 고친다. 학생 학교·학년과 맞으면 고양이가 시험 응원을 한다.

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const back = (q = "") => `/d/manage/exams${q ? `?${q}` : ""}`;

export async function saveExamAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const school = s(form, "school") || s(form, "schoolNew");
  const term = s(form, "term");
  const starts = s(form, "starts");
  const ends = s(form, "ends") || starts;
  const lead = Math.max(0, Math.min(30, Number(s(form, "lead")) || 0));
  const grades = [...new Set(form.getAll("grade").map(String).map((g) => g.trim()).filter(Boolean))];
  if (!school) redirect(back("err=school"));
  if (!TERMS.includes(term)) redirect(back("err=term"));
  if (!DAY.test(starts) || !DAY.test(ends) || ends < starts) redirect(back("err=date"));

  const row = { school, grades, term, starts, ends, lead_days: lead, scope: s(form, "scope").slice(0, 120) };
  const admin = createSupabaseAdmin();
  const { error } = id
    ? await admin.from("exam_periods").update(row).eq("id", id)
    : await admin.from("exam_periods").insert({ ...row, created_by: me.id });
  if (error) redirect(back(/exam_periods/.test(error.message) ? "err=sql" : "err=fail"));
  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${ROLE_LABEL[me.role]} — 시험기간 ${id ? "고침" : "등록"}: ${school}${grades.length ? ` ${grades.join("·")}` : ""} ${term} ${starts}–${ends}`,
  });
  revalidatePath("/d/manage/exams");
  redirect(back(`m=${starts.slice(0, 7)}&ok=1`));
}

export async function deleteExamAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  if (!id) redirect(back());
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("exam_periods").select("school, term, starts").eq("id", id).maybeSingle();
  await admin.from("exam_periods").delete().eq("id", id);
  if (data) await admin.from("audit_log").insert({ actor_id: me.id, text: `${ROLE_LABEL[me.role]} — 시험기간 지움: ${data.school} ${data.term} ${data.starts}` });
  revalidatePath("/d/manage/exams");
  redirect(back());
}
