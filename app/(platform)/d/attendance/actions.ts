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

// 출결 찍기 · 등원 · 하원 · 결석 · 지우기 · 시각 고치기 · 메모. 반 등·하원.
// 원장·부원장은 모든 학생, 강사는 맡은 반 학생만. 날짜는 한국 시각.

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
// 출결 창의 '학부모 문자' 체크. 창에서 물었는데(sms=0) 체크가 꺼져 있으면 이번에는 문자를 쌓지 않는다.
// 묻지 않은 곳(학생 화면 버튼 등)은 원장 스위치대로 나간다.
const smsWanted = (f: FormData) => {
  const v = f.getAll("sms").map(String);
  return !v.length || v.includes("1");
};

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
  // 창에서 고른 시각이 있으면 그 시각. 없으면 오늘은 지금, 지난 날은 수업 시작 시각(없으면 비움)
  const picked = s(form, "time");
  if ((act === "in" || act === "out") && picked && !HM.test(picked)) redirect(backOf(form, "err=time"));
  const now = picked && HM.test(picked) ? atKst(day, picked) : day === today ? new Date().toISOString() : s(form, "start") && HM.test(s(form, "start")) ? atKst(day, s(form, "start")) : null;
  const { data: cur } = await admin.from("attendance").select("in_at, out_at, absent, memo").eq("student_id", student).eq("day", day).maybeSingle();
  const base = { student_id: student, day, marked_by: me.id, updated_at: new Date().toISOString() };
  const keep = { in_at: cur?.in_at ?? null, out_at: cur?.out_at ?? null, absent: cur?.absent ?? false, memo: cur?.memo ?? "" };

  let row: Record<string, unknown> | null = null;
  if (act === "in") row = { ...base, ...keep, in_at: now ?? keep.in_at ?? atKst(day, "00:00"), out_at: null, absent: false };
  else if (act === "out") {
    const out = now ?? atKst(day, "23:59");
    // 고른 하원 시각이 등원보다 앞서면 등원 시각으로 둔다
    row = { ...base, ...keep, in_at: keep.in_at ?? now, out_at: keep.in_at && new Date(out).getTime() < new Date(keep.in_at).getTime() ? keep.in_at : out, absent: false };
  }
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
  if (day === today && (act === "in" || act === "out") && smsWanted(form)) {
    const kind = act === "in" ? "in" : "out";
    const at = String(kind === "in" ? row.in_at : row.out_at);
    after(() => notifyAttendance([{ student, kind, at }], me.id).catch(() => undefined));
  }
  await done(form, "", day === today && (act === "in" || act === "absent") ? me : undefined);
}

// 반 전체 등원 — 아직 아무것도 찍지 않은 학생만
// 반 등·하원(매쓰플랫 반 창 흐름, 원장 12-16): 고른 학생을 한 번에, 시각은 누르기 전에 고른다.
// 시각을 손대지 않으면 지금(오늘) · 수업 시작 시각(지난 날). 문자 체크를 끄면 이번에는 문자를 쌓지 않는다.
export async function classMarkAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  const today = kstDay(new Date().toISOString());
  const day = DAY.test(s(form, "day")) ? s(form, "day") : today;
  const act = s(form, "act") === "out" ? "out" : "in";
  if (act === "out" && day !== today) redirect(backOf(form, "err=act"));
  const ids = [...new Set(form.getAll(act).map(String).filter(Boolean))].slice(0, 80);
  const allowed: string[] = [];
  for (const id of ids) if (await canTouch(admin, me, id)) allowed.push(id);
  if (!allowed.length) redirect(backOf(form, ids.length ? "err=scope" : "err=pick"));
  const hm = s(form, "time");
  if (hm && !HM.test(hm)) redirect(backOf(form, "err=time"));
  const at = hm ? atKst(day, hm) : day === today ? new Date().toISOString() : HM.test(s(form, "start")) ? atKst(day, s(form, "start")) : atKst(day, "00:00");
  const stamp = new Date().toISOString();
  const { data: had } = await admin.from("attendance").select("student_id, in_at, out_at, absent, memo").eq("day", day).in("student_id", allowed);
  const cur = new Map(((had ?? []) as { student_id: string; in_at: string | null; out_at: string | null; absent: boolean; memo: string }[]).map((h) => [h.student_id, h]));

  let rows: { student_id: string; day: string; in_at: string | null; out_at: string | null; absent: boolean; memo: string; marked_by: string; updated_at: string }[];
  if (act === "in") {
    rows = allowed
      .filter((id) => !cur.get(id)?.in_at && !cur.get(id)?.absent)
      .map((id) => ({ student_id: id, day, in_at: at, out_at: null, absent: false, memo: cur.get(id)?.memo ?? "", marked_by: me.id, updated_at: stamp }));
  } else {
    // 하원은 등원한 학생만. 고른 시각이 등원보다 앞서면 등원 시각으로 둔다
    rows = allowed.flatMap((id) => {
      const c = cur.get(id);
      if (!c?.in_at || c.out_at) return [];
      const out = new Date(at).getTime() < new Date(c.in_at).getTime() ? c.in_at : at;
      return [{ student_id: id, day, in_at: c.in_at, out_at: out, absent: false, memo: c.memo ?? "", marked_by: me.id, updated_at: stamp }];
    });
  }
  if (rows.length) {
    const { error } = await admin.from("attendance").upsert(rows, { onConflict: "student_id,day" });
    if (error) redirect(backOf(form, "err=fail"));
    if (day === today && smsWanted(form))
      after(() => notifyAttendance(rows.map((r) => ({ student: r.student_id, kind: act, at: String(act === "in" ? r.in_at : r.out_at) })), me.id).catch(() => undefined));
  }
  await done(form, `ok=${act}&n=${rows.length}`, day === today && act === "in" && rows.length ? me : undefined);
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
  const n = await resendFailed();
  revalidatePath("/d/attendance");
  redirect(smsBack(form, `sms=resent&n=${n}`));
}
