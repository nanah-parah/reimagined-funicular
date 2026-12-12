"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { ledgerFor, reportOf } from "@/lib/platform/reportData";
import { observations, type Reader } from "@/lib/platform/ledger";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const READERS = ["parent", "student", "both"];

// 초안 저장 — 숫자(장부)는 저장할 때마다 새로 센다. "숫자로 초안 다시"는 본문을 관찰 문단으로 바꾼다.
export async function saveReportAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const student = s(form, "student");
  const period = s(form, "period");
  const back = `/d/reports?m=${period}&s=${student}`;
  if (!/^\d{4}-\d{2}$/.test(period) || !student) redirect("/d/reports");
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name").eq("id", student).eq("role", "student").maybeSingle();
  if (!p) redirect("/d/reports");
  const old = await reportOf(student, period);
  if (old?.status === "sent") redirect(`${back}&error=${encodeURIComponent("이미 보낸 보고서는 고칠 수 없습니다.")}`);

  const reader = (READERS.includes(s(form, "reader")) ? s(form, "reader") : "parent") as Reader;
  const ledger = await ledgerFor(student, period);
  const redraft = s(form, "mode") === "redraft";
  const body = redraft || !s(form, "body") ? observations(ledger, p!.name as string, reader).join("\n\n") : String(form.get("body") ?? "").slice(0, 6000);
  const { error } = await admin.from("reports").upsert(
    { student_id: student, kind: "monthly", period, reader, ledger, body, memo: s(form, "memo").slice(0, 2000), created_by: me.id, updated_at: new Date().toISOString() },
    { onConflict: "student_id,kind,period" }
  );
  if (error) redirect(`${back}&error=${encodeURIComponent(`저장하지 못했습니다. ${error.message}`)}`);
  revalidatePath("/d/reports");
  redirect(`${back}&saved=1`);
}

// 확인하고 보내기 — 원장만. 학부모 링크를 열고, 카톡 이미지 네 장을 받을 수 있게 한다.
// 실제 문자·카톡 발송은 원장 휴대폰에서 한다(앱이 대신 보내지 않음).
export async function sendReportAction(form: FormData) {
  const me = await requireRole("director");
  const student = s(form, "student");
  const period = s(form, "period");
  const back = `/d/reports?m=${period}&s=${student}`;
  const r = await reportOf(student, period);
  if (!r) redirect(`${back}&error=${encodeURIComponent("먼저 저장해 주세요.")}`);
  if (r!.status === "sent") redirect(back);
  const via = s(form, "via") === "kakao" ? "카톡 이미지" : s(form, "via") === "both" ? "문자 링크 · 카톡 이미지" : "문자 링크";
  const admin = createSupabaseAdmin();
  const { error } = await admin
    .from("reports")
    .update({ status: "sent", token: randomBytes(16).toString("hex"), sent_at: new Date().toISOString(), sent_via: via })
    .eq("id", r!.id);
  if (error) redirect(`${back}&error=${encodeURIComponent(`보내지 못했습니다. ${error.message}`)}`);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `원장 · ${period} 학습 보고서를 확인하고 열었습니다 (${via})` });
  revalidatePath("/d/reports");
  redirect(`${back}&sent=1`);
}

// 보낸 것을 거두기 — 링크를 닫고 초안으로 되돌린다.
export async function withdrawReportAction(form: FormData) {
  await requireRole("director");
  const student = s(form, "student");
  const period = s(form, "period");
  await createSupabaseAdmin().from("reports").update({ status: "draft", token: null, sent_at: null, sent_via: "" }).eq("student_id", student).eq("kind", "monthly").eq("period", period);
  revalidatePath("/d/reports");
  redirect(`/d/reports?m=${period}&s=${student}`);
}
