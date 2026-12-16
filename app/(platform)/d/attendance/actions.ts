"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { canTouch } from "@/lib/platform/issues";
import { atKst } from "@/lib/platform/attendance";
import { kstDay } from "@/lib/platform/ledger";
import { attendanceAllMarked, leaveStaffCheer } from "@/lib/platform/cheerServer";
import { notifyAttendance, resendFailed, sendTest, setSmsOn } from "@/lib/platform/attendanceSms";
import type { Me } from "@/lib/platform/session";

// 출결 찍기 — 등원 · 하원 · 결석 · 지우기 · 시각 고치기 · 메모. 반 전체 등원.
// 원장·부원장은 모든 학생, 강사는 맡은 반 학생만. 날짜는 한국 시각.

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

// 돌아갈 곳 — 출결 화면이나 학생 화면 안에서만
function backOf(f: FormData, note = "") {
  const b = s(f, "back");
  const ok = /^\/(d|t)\/(attendance|students|my)(\?|$)/.test(b) ? b : "/d/attendance";
  return note ? `${ok}${ok.includes("?") ? "&" : "?"}${note}` : ok;
}

async function done(f: FormData, note = "", me?: Me) {
  // 오늘 수업 반 학생을 모두 찍은 순간 — 고양이가 한 번 올라온다(하루 한 번)
  if (me && (await attendanceAllMarked(me).catch(() => false))) await leaveStaffCheer("attend");
  revalidatePath("/d/attendance");
  revalidatePath("/t/attendance");
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  revalidatePath("/d/my");
  redirect(backOf(f, note));
}

export async function markAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  const student = s(form, "student");
  const today = kstDay(new Date().toISOString());
  const day = DAY.test(s(form, "day")) ? s(form, "day") : today;
  const act = s(form, "act");
  if (!student || !(await canTouch(admin, me, student))) redirect(backOf(form, "err=scope"));
  // 지금 시각은 오늘에만. 지난 날을 찍으면 수업 시작 시각(없으면 비움)으로 둔다
  const now = day === today ? new Date().toISOString() : s(form, "start") && HM.test(s(form, "start")) ? atKst(day, s(form, "start")) : null;
  const { data: cur } = await admin.from("attendance").select("in_at, out_at, absent, memo").eq("student_id", student).eq("day", day).maybeSingle();
  const base = { student_id: student, day, marked_by: me.id, updated_at: new Date().toISOString() };
  const keep = { in_at: cur?.in_at ?? null, out_at: cur?.out_at ?? null, absent: cur?.absent ?? false, memo: cur?.memo ?? "" };

  let row: Record<string, unknown> | null = null;
  if (act === "in") row = { ...base, ...keep, in_at: now ?? keep.in_at ?? atKst(day, "00:00"), out_at: null, absent: false };
  else if (act === "out") row = { ...base, ...keep, in_at: keep.in_at ?? now, out_at: now ?? atKst(day, "23:59"), absent: false };
  else if (act === "absent") row = { ...base, ...keep, in_at: null, out_at: null, absent: true };
  else if (act === "time") {
    const tin = s(form, "in"), tout = s(form, "out");
    if ((tin && !HM.test(tin)) || (tout && !HM.test(tout))) redirect(backOf(form, "err=time"));
    if (tin && tout && tout < tin) redirect(backOf(form, "err=order"));
    row = { ...base, ...keep, in_at: tin ? atKst(day, tin) : null, out_at: tout ? atKst(day, tout) : null, absent: false };
  } else if (act === "memo") row = { ...base, ...keep, memo: s(form, "memo").slice(0, 200) };
  else if (act === "clear") {
    if (cur?.memo) await admin.from("attendance").update({ in_at: null, out_at: null, absent: false, marked_by: me.id, updated_at: base.updated_at }).eq("student_id", student).eq("day", day);
    else await admin.from("attendance").delete().eq("student_id", student).eq("day", day);
    await done(form);
  }
  if (!row) redirect(backOf(form, "err=act"));
  const { error } = await admin.from("attendance").upsert(row, { onConflict: "student_id,day" });
  if (error) redirect(backOf(form, /attendance/.test(error.message) && /exist|find/.test(error.message) ? "err=sql" : "err=fail"));
  // 학부모 문자: 오늘 누른 등원·하원만, 화면을 돌려준 뒤에 보낸다
  if (day === today && (act === "in" || act === "out")) {
    const kind = act === "in" ? "in" : "out";
    const at = String(kind === "in" ? row.in_at : row.out_at);
    after(() => notifyAttendance([{ student, kind, at }], me.id).catch(() => undefined));
  }
  await done(form, "", day === today && (act === "in" || act === "absent") ? me : undefined);
}

// 반 전체 등원 — 아직 아무것도 찍지 않은 학생만
export async function classInAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  const today = kstDay(new Date().toISOString());
  const day = DAY.test(s(form, "day")) ? s(form, "day") : today;
  const ids = [...new Set(form.getAll("student").map(String).filter(Boolean))].slice(0, 80);
  const allowed: string[] = [];
  for (const id of ids) if (await canTouch(admin, me, id)) allowed.push(id);
  if (!allowed.length) redirect(backOf(form, "err=scope"));
  const { data: had } = await admin.from("attendance").select("student_id, in_at, absent").eq("day", day).in("student_id", allowed);
  const marked = new Set(((had ?? []) as { student_id: string; in_at: string | null; absent: boolean }[]).filter((h) => h.in_at || h.absent).map((h) => h.student_id));
  const at = day === today ? new Date().toISOString() : HM.test(s(form, "start")) ? atKst(day, s(form, "start")) : atKst(day, "00:00");
  const rows = allowed.filter((id) => !marked.has(id)).map((id) => ({ student_id: id, day, in_at: at, out_at: null, absent: false, marked_by: me.id, updated_at: new Date().toISOString() }));
  if (rows.length) {
    const { error } = await admin.from("attendance").upsert(rows, { onConflict: "student_id,day" });
    if (error) redirect(backOf(form, "err=fail"));
    if (day === today) after(() => notifyAttendance(rows.map((r) => ({ student: r.student_id, kind: "in" as const, at: r.in_at })), me.id).catch(() => undefined));
  }
  await done(form, `ok=in&n=${rows.length}`, day === today && rows.length ? me : undefined);
}

// ───────── 학부모 출결 문자(원장만) ─────────
const smsBack = (f: FormData, note: string) => {
  const b = s(f, "back");
  const ok = /^\/d\/attendance(\?|$)/.test(b) ? b : "/d/attendance";
  return `${ok}${ok.includes("?") ? "&" : "?"}${note}#sms`;
};

export async function smsSwitchAction(form: FormData) {
  const me = await requireRole("director");
  const on = s(form, "on") === "1";
  const ok = await setSmsOn(on, me.id);
  revalidatePath("/d/attendance");
  revalidatePath("/t/attendance");
  redirect(smsBack(form, ok ? `sms=${on ? "on" : "off"}` : "sms=sql"));
}

export async function smsTestAction(form: FormData) {
  const me = await requireRole("director");
  const r = await sendTest(s(form, "to"), me.id);
  revalidatePath("/d/attendance");
  redirect(smsBack(form, r.ok ? "sms=test" : `sms=testfail&why=${encodeURIComponent(r.error)}`));
}

export async function smsResendAction(form: FormData) {
  await requireRole("director");
  const day = DAY.test(s(form, "day")) ? s(form, "day") : kstDay(new Date().toISOString());
  const n = await resendFailed(day);
  revalidatePath("/d/attendance");
  redirect(smsBack(form, `sms=resent&n=${n}`));
}
