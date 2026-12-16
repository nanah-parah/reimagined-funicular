import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { kstDay } from "./ledger";
import { kstTime } from "./attendance";
import { attendanceText, mobileOf, SMS_HEAD, type SmsKind } from "./sms";
import { sendSolapi, solapiConfig, type Outgoing } from "./solapi";

// 학부모 출결 문자 보내기. 세 가지가 모두 맞아야 나간다.
//   1) Vercel 에 솔라피 키 세 개(solapi.ts)
//   2) Supabase 에 문자 표(11_출결_문자.sql)
//   3) 원장이 출결 화면에서 '켜기'를 눌러 둠(app_settings.sms_attendance.on)
// 오늘 찍은 등원·하원만 보낸다. 지난 날을 고치거나 시각을 고쳐도 나가지 않는다.
// 결석은 보내지 않는다(대개 학부모님이 먼저 알려 주신다).

export type SmsState = { keys: boolean; sql: boolean; on: boolean; sender: string };
export type LogRow = {
  id: number; student_id: string | null; day: string; kind: "in" | "out" | "test";
  to_phone: string; body: string; status: "sending" | "sent" | "failed"; error: string; at: string;
};

const SETTING = "sms_attendance";

export async function smsState(admin: SupabaseClient = createSupabaseAdmin()): Promise<SmsState> {
  const c = solapiConfig();
  const { data, error } = await admin.from("app_settings").select("value").eq("key", SETTING).maybeSingle();
  const on = !error && (data?.value as { on?: boolean } | null)?.on === true;
  return { keys: !!c, sql: !error, on, sender: c?.sender ?? "" };
}

export async function setSmsOn(on: boolean, by: string) {
  const admin = createSupabaseAdmin();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: SETTING, value: { on }, updated_by: by, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) return false;
  await admin.from("audit_log").insert({ actor_id: by, text: `원장 · 학부모 출결 문자를 ${on ? "켰습니다" : "껐습니다"}` });
  return true;
}

type Event = { student: string; kind: SmsKind; at: string };

// 출결을 찍은 뒤(after) 부른다. 화면을 기다리게 하지 않는다.
export async function notifyAttendance(events: Event[], by: string) {
  const c = solapiConfig();
  if (!c || !events.length) return;
  const admin = createSupabaseAdmin();
  const st = await smsState(admin);
  if (!st.sql || !st.on) return;
  const today = kstDay(new Date().toISOString());
  const todays = events.filter((e) => kstDay(e.at) === today);
  if (!todays.length) return;
  const ids = [...new Set(todays.map((e) => e.student))];

  const [{ data: people }, { data: gs }] = await Promise.all([
    admin.from("profiles").select("id, name, status").in("id", ids),
    admin.from("guardians").select("student_id, phone, sms_attendance").in("student_id", ids),
  ]);
  const nameOf = new Map(((people ?? []) as { id: string; name: string; status: string }[]).filter((p) => p.status !== "left").map((p) => [p.id, p.name]));
  const phonesOf = new Map<string, string[]>();
  for (const g of (gs ?? []) as { student_id: string; phone: string; sms_attendance: boolean }[]) {
    const p = mobileOf(g.phone);
    if (!g.sms_attendance || !p) continue;
    phonesOf.set(g.student_id, [...new Set([...(phonesOf.get(g.student_id) ?? []), p])]);
  }

  const rows = todays.flatMap((e) => {
    const name = nameOf.get(e.student);
    if (!name) return [];
    return (phonesOf.get(e.student) ?? []).map((to) => ({
      student_id: e.student, day: today, kind: e.kind, to_phone: to, body: attendanceText(name, e.kind, e.at), status: "sending", sent_by: by,
    }));
  });
  if (!rows.length) return;
  // 먼저 적어 두고(같은 줄이 이미 있으면 건너뜀), 적힌 것만 보낸다. 두 번 눌러도 한 번만 나간다.
  const { data: fresh, error } = await admin
    .from("sms_log")
    .upsert(rows, { onConflict: "student_id,day,kind,to_phone", ignoreDuplicates: true })
    .select("id, to_phone, body");
  if (error || !fresh?.length) return;
  await deliver(admin, c, fresh as { id: number; to_phone: string; body: string }[]);
}

async function deliver(admin: SupabaseClient, c: NonNullable<ReturnType<typeof solapiConfig>>, list: { id: number; to_phone: string; body: string }[]) {
  const out: Outgoing[] = list.map((r) => ({ ref: String(r.id), to: r.to_phone, text: r.body }));
  const res = await sendSolapi(c, out);
  await Promise.all(
    res.map((r) =>
      admin
        .from("sms_log")
        .update({ status: r.ok ? "sent" : "failed", error: r.error.slice(0, 200), message_id: r.messageId, at: new Date().toISOString() })
        .eq("id", Number(r.ref))
    )
  );
}

// 시험 문자 — 켜기 전에 원장 번호로 한 통. 키와 발신번호가 맞는지 본다.
export async function sendTest(to: string, by: string): Promise<{ ok: boolean; error: string }> {
  const c = solapiConfig();
  if (!c) return { ok: false, error: "솔라피 키나 중계 값이 아직 없습니다" };
  const phone = mobileOf(to);
  if (!phone) return { ok: false, error: "휴대폰 번호가 아닙니다" };
  const admin = createSupabaseAdmin();
  const now = new Date().toISOString();
  const body = `${SMS_HEAD} 출결 문자 시험 ${kstTime(now)}`;
  const { data, error } = await admin
    .from("sms_log")
    .insert({ student_id: null, day: kstDay(now), kind: "test", to_phone: phone, body, status: "sending", sent_by: by })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "문자 표가 아직 없습니다" };
  const [r] = await sendSolapi(c, [{ ref: String(data.id), to: phone, text: body }]);
  await admin.from("sms_log").update({ status: r.ok ? "sent" : "failed", error: r.error.slice(0, 200), message_id: r.messageId }).eq("id", data.id);
  return { ok: r.ok, error: r.error };
}

// 오늘 실패한 출결 문자를 다시 보낸다(잔액 부족 등을 고친 뒤)
export async function resendFailed(day: string): Promise<number> {
  const c = solapiConfig();
  if (!c) return 0;
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("sms_log").select("id, to_phone, body").eq("day", day).eq("status", "failed").neq("kind", "test");
  const list = (data ?? []) as { id: number; to_phone: string; body: string }[];
  if (!list.length) return 0;
  await deliver(admin, c, list);
  return list.length;
}

// 그날 보낸 문자(출결 화면 표시용)
export async function smsLogOf(day: string, ids: string[]): Promise<LogRow[]> {
  const admin = createSupabaseAdmin();
  const { data, error } = await admin
    .from("sms_log")
    .select("id, student_id, day, kind, to_phone, body, status, error, at")
    .eq("day", day)
    .order("at", { ascending: false })
    .limit(2000);
  if (error) return [];
  const keep = new Set(ids);
  return ((data ?? []) as LogRow[]).filter((r) => r.kind === "test" || (r.student_id && keep.has(r.student_id)));
}
