import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { kstDay } from "./ledger";
import { kstTime } from "./attendance";
import { attendanceText, mobileOf, SMS_HEAD, type SmsKind } from "./sms";

// 학부모 출결 문자. 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 등록한 고정 공인 IP 에서만 받는다.
// Vercel 은 IP 가 고정되지 않으므로, 앱은 문자를 '대기'로 쌓기만 하고
// 학원 맥의 중계 프로그램(smsRelaySource.ts)이 몇 초마다 가져가 학원 인터넷으로 보낸다.
// 나가는 조건: 11_출결_문자.sql 실행 · 학원 맥에 중계 설치 · 원장이 '켜기'.
// 오늘 찍은 등원·하원만 쌓는다. 지난 날, 시각 고치기, 결석은 쌓지 않는다.
// 학원 맥이 꺼져 있던 동안 쌓인 것은 10분이 지나면 보내지 않고 실패로 둔다(늦은 문자 막기).

export type Relay = { seenAt: string | null; ip: string; sender: string; alive: boolean };
export type SmsState = { sql: boolean; on: boolean; relay: Relay };
export type LogRow = {
  id: number; student_id: string | null; day: string; kind: "in" | "out" | "test";
  to_phone: string; body: string; status: "queued" | "sending" | "sent" | "failed"; error: string; at: string;
};

const SETTING = "sms_attendance";
const RELAY = "sms_relay";
export const QUEUE_MINUTES = 10;
const ALIVE_MS = 2 * 60 * 1000;

export async function smsState(admin: SupabaseClient = createSupabaseAdmin()): Promise<SmsState> {
  const { data, error } = await admin.from("app_settings").select("key, value").in("key", [SETTING, RELAY]);
  const rows = new Map(((data ?? []) as { key: string; value: Record<string, unknown> }[]).map((r) => [r.key, r.value ?? {}]));
  const r = rows.get(RELAY) ?? {};
  const seenAt = typeof r.seen_at === "string" ? r.seen_at : null;
  const relay: Relay = {
    seenAt,
    ip: typeof r.ip === "string" ? r.ip : "",
    sender: typeof r.sender === "string" ? r.sender : "",
    alive: !!seenAt && Date.now() - new Date(seenAt).getTime() < ALIVE_MS,
  };
  return { sql: !error && rows.has(RELAY), on: rows.get(SETTING)?.on === true, relay };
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

// 중계 열쇠(설치 파일에만 들어간다. 화면 상태에는 싣지 않는다)
export async function relayToken(): Promise<string> {
  const { data } = await createSupabaseAdmin().from("app_settings").select("value").eq("key", RELAY).maybeSingle();
  const t = (data?.value as { token?: unknown } | null)?.token;
  return typeof t === "string" ? t : "";
}

// 설치 파일을 내려받을 때 발신번호를 적어 둔다(화면 표시용). 솔라피 비밀 키는 앱에 남기지 않는다.
export async function rememberSender(sender: string, by: string) {
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("app_settings").select("value").eq("key", RELAY).maybeSingle();
  if (!data) return;
  await admin
    .from("app_settings")
    .update({ value: { ...(data.value as object), sender }, updated_by: by, updated_at: new Date().toISOString() })
    .eq("key", RELAY);
}

// 오래된 대기·보내는 중을 실패로. 중계 함수(sms_relay_claim)도 같은 일을 한다.
async function expireStale(admin: SupabaseClient) {
  const now = Date.now();
  await admin
    .from("sms_log")
    .update({ status: "failed", error: "학원 중계 컴퓨터가 꺼져 있어 보내지 않음" })
    .eq("status", "queued")
    .lt("at", new Date(now - QUEUE_MINUTES * 60 * 1000).toISOString());
  await admin
    .from("sms_log")
    .update({ status: "failed", error: "중계가 끝맺지 못함" })
    .eq("status", "sending")
    .lt("at", new Date(now - 5 * 60 * 1000).toISOString());
}

type Event = { student: string; kind: SmsKind; at: string };

// 출결을 찍은 뒤(after) 부른다. 화면을 기다리게 하지 않는다.
export async function notifyAttendance(events: Event[], by: string) {
  if (!events.length) return;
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
      student_id: e.student, day: today, kind: e.kind, to_phone: to, body: attendanceText(name, e.kind, e.at), status: "queued", sent_by: by,
    }));
  });
  if (!rows.length) return;
  // 같은 학생·날·종류·번호가 이미 있으면 건너뛴다. 두 번 눌러도 한 번만 나간다.
  await admin.from("sms_log").upsert(rows, { onConflict: "student_id,day,kind,to_phone", ignoreDuplicates: true });
}

// 시험 문자 · 켜기 전에 원장 번호로 한 통. 학원 맥이 몇 초 안에 가져가 보낸다.
export async function sendTest(to: string, by: string): Promise<{ ok: boolean; error: string }> {
  const phone = mobileOf(to);
  if (!phone) return { ok: false, error: "휴대폰 번호가 아닙니다" };
  const admin = createSupabaseAdmin();
  const now = new Date().toISOString();
  const body = `${SMS_HEAD} 출결 문자 시험 ${kstTime(now)}`;
  const { error } = await admin
    .from("sms_log")
    .insert({ student_id: null, day: kstDay(now), kind: "test", to_phone: phone, body, status: "queued", sent_by: by });
  if (error) return { ok: false, error: "문자 표가 아직 없습니다" };
  return { ok: true, error: "" };
}

// 오늘 실패한 출결 문자를 다시 대기로(잔액 충전, 학원 맥 켜기 등을 고친 뒤). 지난 날은 다시 보내지 않는다.
export async function resendFailed(): Promise<number> {
  const admin = createSupabaseAdmin();
  const today = kstDay(new Date().toISOString());
  const { data } = await admin
    .from("sms_log")
    .update({ status: "queued", error: "", at: new Date().toISOString() })
    .eq("day", today)
    .eq("status", "failed")
    .neq("kind", "test")
    .select("id");
  return (data ?? []).length;
}

// 그날 문자(출결 화면 표시용)
export async function smsLogOf(day: string, ids: string[]): Promise<LogRow[]> {
  const admin = createSupabaseAdmin();
  await expireStale(admin).catch(() => undefined);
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
