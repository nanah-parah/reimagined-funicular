"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import {
  ROLE_LABEL,
  STATUS_LABEL,
  josa,
  accountEmail,
  isBirth6,
  nextLoginId,
  type Status,
} from "@/lib/platform/accounts";

export type RegisterState =
  | { ok: false; message: string }
  | { ok: true; message: string; loginId: string; name: string };

const s = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function classIdFor(admin: ReturnType<typeof createSupabaseAdmin>, name: string) {
  if (!name) return null;
  const { data: found } = await admin.from("classes").select("id").eq("name", name).maybeSingle();
  if (found) return found.id as string;
  const { data: made, error } = await admin.from("classes").insert({ name }).select("id").single();
  if (error) throw error;
  return made.id as string;
}

export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const me = await requireRole("director", "vice");
  const kind = s(form, "kind") === "teacher" ? "teacher" : "student";
  if (kind === "teacher" && me.role !== "director") {
    return { ok: false, message: "강사 등록은 원장만 할 수 있습니다." };
  }

  const name = s(form, "name");
  const birth = s(form, "birth");
  const className = s(form, "className");
  if (!name) return { ok: false, message: "이름을 적어 주세요." };
  if (!isBirth6(birth)) return { ok: false, message: "생년월일을 여섯 자리로 적어 주세요. 예: 100315" };
  if (kind === "student" && form.get("consentPrivacy") !== "on") {
    return { ok: false, message: "개인정보 수집·이용 동의가 있어야 등록할 수 있습니다." };
  }

  const admin = createSupabaseAdmin();
  const classId = await classIdFor(admin, className);

  // 아이디 발급 — 동시에 두 명을 등록해 번호가 겹치면 한 번 더 시도한다.
  let loginId = "";
  let userId = "";
  for (let attempt = 0; attempt < 3 && !userId; attempt++) {
    const { data: rows } = await admin.from("profiles").select("login_id");
    loginId = nextLoginId(kind, (rows ?? []).map((r) => r.login_id as string), new Date().getFullYear());
    const { data, error } = await admin.auth.admin.createUser({
      email: accountEmail(loginId),
      password: birth,
      email_confirm: true,
      user_metadata: { login_id: loginId },
    });
    if (error) continue;
    const { error: pErr } = await admin
      .from("profiles")
      .insert({ id: data.user.id, login_id: loginId, name, role: kind });
    if (pErr) {
      await admin.auth.admin.deleteUser(data.user.id);
      continue;
    }
    userId = data.user.id;
  }
  if (!userId) return { ok: false, message: "아이디를 발급하지 못했습니다. 잠시 뒤 다시 눌러 주세요." };

  if (kind === "student") {
    const gradeSchool = s(form, "gradeSchool");
    const [grade, ...rest] = gradeSchool.split("·").map((x) => x.trim());
    const details: Record<string, string | boolean | null> = {
      student_id: userId,
      grade: grade ?? "",
      school: rest.join(" · "),
      class_id: classId,
      career_hope: s(form, "career"),
      consent_privacy_at: new Date().toISOString(),
      consent_diagnosis: form.get("consentDiagnosis") === "on",
    };
    const studentPhone = s(form, "studentPhone");
    const { error: dErr } = await admin
      .from("student_details")
      .insert(studentPhone ? { ...details, phone: studentPhone } : details);
    // 휴대폰 열을 더하는 SQL을 아직 돌리지 않았으면, 번호만 빼고 나머지는 저장한다.
    if (dErr && studentPhone) await admin.from("student_details").insert(details);
    if (s(form, "guardianName") || s(form, "phone")) {
      await admin.from("guardians").insert({
        student_id: userId,
        name: s(form, "guardianName"),
        relation: s(form, "relation"),
        phone: s(form, "phone"),
        phone_alt: s(form, "phoneAlt"),
        sms_attendance: form.get("smsAttendance") === "on",
        sms_notice: form.get("smsNotice") === "on",
      });
    }
  } else if (classId) {
    await admin.from("classes").update({ teacher_id: userId }).eq("id", classId);
  }

  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${ROLE_LABEL[me.role]} — ${josa(name, ["을", "를"])} ${josa(ROLE_LABEL[kind], ["으로", "로"])} 등록했습니다 (${loginId}${className ? `, ${className}` : ""})`,
  });

  revalidatePath("/d/manage");
  return { ok: true, message: "등록했습니다.", loginId, name };
}

export async function unlockAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name, role").eq("id", id).maybeSingle();
  if (!p) return;
  if (me.role === "vice" && p.role !== "student") return;
  await admin.from("profiles").update({ failed_attempts: 0, locked_at: null }).eq("id", id);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${ROLE_LABEL[me.role]} — ${p.name}의 잠금을 풀었습니다` });
  revalidatePath("/d/manage");
}

// 비밀번호를 잊었을 때 — 원장·부원장이 임시 비밀번호(보통 생년월일 여섯 자리)로 되돌린다.
// 다음에 들어오면 다시 바꾸는 화면으로 간다. 잠금도 함께 푼다.
export async function resetPasswordAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const temp = s(form, "temp");
  if (!isBirth6(temp)) return;
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name, role").eq("id", id).maybeSingle();
  if (!p || p.role === "director" || id === me.id) return;
  if (me.role === "vice" && p.role !== "student") return;
  const { error } = await admin.auth.admin.updateUserById(id, { password: temp });
  if (error) return;
  await admin.from("profiles").update({ failed_attempts: 0, locked_at: null, password_set_at: null }).eq("id", id);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${ROLE_LABEL[me.role]} — ${p.name}의 비밀번호를 처음으로 되돌렸습니다` });
  revalidatePath("/d/manage");
}

export async function setStatusAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const status = s(form, "status") as Status;
  if (!(status in STATUS_LABEL) || id === me.id) return;
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name, role").eq("id", id).maybeSingle();
  if (!p || p.role === "director") return;
  if (me.role === "vice" && p.role !== "student") return;
  await admin.from("profiles").update({ status }).eq("id", id);
  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${ROLE_LABEL[me.role]} — ${josa(p.name, ["을", "를"])} ${josa(STATUS_LABEL[status], ["으로", "로"])} 바꿨습니다`,
  });
  revalidatePath("/d/manage");
}
