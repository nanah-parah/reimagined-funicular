"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";

// 관리 › 진단 — 원장만. 사전 진단 응답은 부원장·강사에게도 열지 않는다(2026-12_platform_accounts.sql 원칙).

const s = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const back = (id: string, q: string) => redirect(`/d/manage/diagnosis/${id}?${q}`);

// 응답을 원생에게 잇기 · 풀기
export async function linkStudentAction(form: FormData) {
  await requireRole("director");
  const id = s(form, "id");
  const student = s(form, "student");
  if (!id) redirect("/d/manage/diagnosis");
  const admin = createSupabaseAdmin();
  if (student) {
    const { data: p } = await admin.from("profiles").select("id").eq("id", student).eq("role", "student").maybeSingle();
    if (!p) back(id, "err=who");
  }
  const { error } = await admin
    .from("submissions")
    .update(student ? { student_id: student, linked_at: new Date().toISOString() } : { student_id: null, linked_at: null })
    .eq("id", id);
  if (error) back(id, /student_id|linked_at/.test(error.message) ? "err=sql" : "err=fail");
  revalidatePath("/d/manage/diagnosis");
  revalidatePath("/d/manage");
  back(id, student ? "ok=link" : "ok=unlink");
}

// 원장 메모 · 권장 수업 방향
export async function saveDiagnosisMemoAction(form: FormData) {
  await requireRole("director");
  const id = s(form, "id");
  if (!id) redirect("/d/manage/diagnosis");
  const { error } = await createSupabaseAdmin()
    .from("submissions")
    .update({
      admin_memo: String(form.get("admin_memo") ?? "").slice(0, 5000),
      recommendation: String(form.get("recommendation") ?? "").slice(0, 5000),
    })
    .eq("id", id);
  if (error) back(id, "err=fail");
  revalidatePath(`/d/manage/diagnosis/${id}`);
  back(id, "ok=memo");
}

// 학생 응답 지우기(목록·결과지 둘 다에서, 원장 12-16) — 되돌릴 수 없다. 화면에서 이름을 다시 쳐서 확인한다.
export async function deleteDiagnosisAction(form: FormData) {
  await requireRole("director");
  const id = s(form, "id");
  // 목록에서 지우면 목록으로 돌아간다
  const fromList = s(form, "from") === "list";
  const fail = (q: string) => (fromList ? redirect(`/d/manage/diagnosis?${q}`) : back(id, q));
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("submissions").select("student_name").eq("id", id).maybeSingle();
  if (!data) redirect("/d/manage/diagnosis");
  if (s(form, "confirm").replace(/\s/g, "") !== String(data!.student_name).replace(/\s/g, "")) fail("err=name");
  const { error } = await admin.from("submissions").delete().eq("id", id);
  if (error) fail("err=fail");
  revalidatePath("/d/manage/diagnosis");
  redirect("/d/manage/diagnosis?deleted=1");
}
