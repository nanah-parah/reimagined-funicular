"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";

// 학생 성향 참고용 사주(원장 12-16). 원장만 쓴다. 부원장이 불러도 막는다.
const s = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: string) => /^\d{2}:\d{2}$/.test(v);

async function director() {
  const me = await requireRole("director", "vice");
  if (me.role !== "director") redirect("/d/manage");
  return me;
}

// 학생 한 명: 동의 받은 날과 태어난 시각
export async function saveStudentSajuAction(form: FormData) {
  await director();
  const id = s(form, "id");
  const consent = form.get("consent") === "on";
  const consentOn = s(form, "consentOn");
  const time = s(form, "birthTime");
  if (!id) redirect("/d/manage/saju");
  if ((consent && !isDay(consentOn)) || (time && !isTime(time))) redirect(`/d/manage/saju?s=${id}&err=form`);
  const { error } = await createSupabaseAdmin()
    .from("saju_notes")
    .upsert({ person_id: id, consent_on: consent ? consentOn : null, birth_time: time || null, updated_at: new Date().toISOString() });
  if (error) redirect(`/d/manage/saju?s=${id}&err=sql`);
  revalidatePath("/d/manage/saju");
  redirect(`/d/manage/saju?s=${id}`);
}

// 원장 본인: 생년월일과 시각
export async function saveMySajuAction(form: FormData) {
  const me = await director();
  const day = s(form, "birthDate");
  const time = s(form, "birthTime");
  const back = s(form, "back") || "/d/manage/saju";
  if ((day && !isDay(day)) || (time && !isTime(time))) redirect(`/d/manage/saju?err=form`);
  const { error } = await createSupabaseAdmin()
    .from("saju_notes")
    .upsert({ person_id: me.id, birth_date: day || null, birth_time: time || null, updated_at: new Date().toISOString() });
  if (error) redirect(`/d/manage/saju?err=sql`);
  revalidatePath("/d/manage/saju");
  redirect(back.startsWith("/d/manage/saju") ? back : "/d/manage/saju");
}
