"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allRowsOr } from "@/lib/platform/allRows";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import {
  ROLE_LABEL,
  STATUS_LABEL,
  josa,
  sameName,
  statusLabel,
  type Role,
  accountEmail,
  isBirth6,
  nextLoginId,
  type Status,
} from "@/lib/platform/accounts";
import { canSeat } from "@/lib/platform/classes";
import { pickGrade } from "@/lib/platform/grades";
import { mobileOf } from "@/lib/platform/sms";
import { menuOffFrom, type StaffRole } from "@/lib/platform/menus";

export type RegisterState =
  | { ok: false; message: string }
  | { ok: true; message: string; loginId: string; name: string };

const s = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

// 선생님이 맡을 반을 반 편성과 맞춘다(원장 12-16). 고른 반은 담당을 이 사람으로, 고르지 않은 반에서 담당이던 것은 비운다.
// 담당이 된 반에서 이 사람이 보조였으면 보조 칸은 비운다. 바뀐 반 이름을 돌려준다.
async function setTeacherClasses(admin: ReturnType<typeof createSupabaseAdmin>, who: string, picked: string[]) {
  const { data } = await admin.from("classes").select("id, name, teacher_id, co_teacher_id");
  const rows = (data ?? []) as { id: string; name: string; teacher_id: string | null; co_teacher_id: string | null }[];
  const changed: string[] = [];
  for (const c of rows) {
    const want = picked.includes(c.id);
    const has = c.teacher_id === who;
    if (want && !has) {
      await admin.from("classes").update({ teacher_id: who, co_teacher_id: c.co_teacher_id === who ? null : c.co_teacher_id }).eq("id", c.id);
      changed.push(c.name);
    } else if (!want && has) {
      await admin.from("classes").update({ teacher_id: null }).eq("id", c.id);
      changed.push(c.name);
    }
  }
  return { changed, names: rows.filter((c) => picked.includes(c.id)).map((c) => c.name) };
}

export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const me = await requireRole("director", "vice");
  const kind = s(form, "kind") === "teacher" ? "teacher" : "student";
  // 선생님은 강사·부원장 중에서 고른다(원장 요청 12-16). 아이디는 둘 다 선생님 번호대(parah101부터).
  const role: "student" | StaffRole = kind === "teacher" && s(form, "staffRole") === "vice" ? "vice" : kind;
  if (kind === "teacher" && me.role !== "director") {
    return { ok: false, message: "강사 등록은 원장만 할 수 있습니다." };
  }

  const name = s(form, "name");
  const birth = s(form, "birth");
  const classId = kind === "student" ? s(form, "classId") || null : null;
  if (!name) return { ok: false, message: "이름을 적어 주세요." };
  if (!isBirth6(birth)) return { ok: false, message: "생년월일을 여섯 자리로 적어 주세요. 예: 100315" };
  if (kind === "student" && form.get("consentPrivacy") !== "on") {
    return { ok: false, message: "개인정보 수집·이용 동의가 있어야 등록할 수 있습니다." };
  }

  const admin = createSupabaseAdmin();
  // 학생 반 — 반 편성의 반에서 고른다. 정원 규칙도 반 편성과 같다
  let className = "";
  if (classId) {
    const [{ data: c }, { count }] = await Promise.all([
      admin.from("classes").select("id, name, capacity").eq("id", classId).maybeSingle(),
      admin.from("student_details").select("student_id", { count: "exact", head: true }).eq("class_id", classId),
    ]);
    if (!c) return { ok: false, message: "그 반을 찾지 못했습니다. 화면을 새로 고쳐 주세요." };
    const ok = canSeat({ classId: null }, { id: c.id, count: count ?? 0, capacity: c.capacity });
    if (!ok.ok) return { ok: false, message: `${c.name} 반은 ${ok.reason}` };
    className = c.name as string;
  }

  // 아이디 발급 — 동시에 두 명을 등록해 번호가 겹치면 한 번 더 시도한다.
  let loginId = "";
  let userId = "";
  for (let attempt = 0; attempt < 3 && !userId; attempt++) {
    const { data: rows } = await admin.from("profiles").select("login_id");
    loginId = nextLoginId(kind, (rows ?? []).map((r) => r.login_id as string));
    const { data, error } = await admin.auth.admin.createUser({
      email: accountEmail(loginId),
      password: birth,
      email_confirm: true,
      user_metadata: { login_id: loginId },
    });
    if (error) continue;
    const { error: pErr } = await admin
      .from("profiles")
      .insert({ id: data.user.id, login_id: loginId, name, role });
    if (pErr) {
      await admin.auth.admin.deleteUser(data.user.id);
      continue;
    }
    userId = data.user.id;
  }
  if (!userId) return { ok: false, message: "아이디를 발급하지 못했습니다. 잠시 뒤 다시 눌러 주세요." };

  if (kind === "student") {
    const details: Record<string, string | boolean | null> = {
      student_id: userId,
      grade: pickGrade(s(form, "grade")) ?? "",
      school: s(form, "school"),
      class_id: classId,
      career_hope: s(form, "career"),
      consent_privacy_at: new Date().toISOString(),
      consent_diagnosis: form.get("consentDiagnosis") === "on",
    };
    const studentPhone = s(form, "studentPhone");
    const withBirth: Record<string, string | boolean | null> = { ...details, birth }; // 생일 응원(고양이)에 쓴다
    let { error: dErr } = await admin
      .from("student_details")
      .insert(studentPhone ? { ...withBirth, phone: studentPhone } : withBirth);
    // 휴대폰 열·생일 열을 더하는 SQL을 아직 돌리지 않았으면, 그 칸만 빼고 나머지는 저장한다.
    if (dErr && studentPhone) ({ error: dErr } = await admin.from("student_details").insert(withBirth));
    if (dErr) await admin.from("student_details").insert(details);
    // 학원 등록일 — 오늘이 아니면 적는다(앱보다 먼저 다니던 학생). 칸이 없으면 건너뛴다
    const enrolledOn = s(form, "enrolledOn");
    if (/^\d{4}-\d{2}-\d{2}$/.test(enrolledOn)) await admin.from("student_details").update({ enrolled_on: enrolledOn }).eq("student_id", userId);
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
  } else {
    const picked = form.getAll("classIds").map(String).filter(Boolean);
    if (picked.length) className = (await setTeacherClasses(admin, userId, picked)).names.join(", ");
    // 끈 메뉴. menu_off 칸 SQL 을 아직 안 돌렸으면 건너뛴다(모든 메뉴를 쓴다)
    const off = menuOffFrom(role as StaffRole, form.getAll("menu").map(String));
    if (off.length) await admin.from("profiles").update({ menu_off: off }).eq("id", userId);
  }

  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${ROLE_LABEL[me.role]} · ${josa(name, ["을", "를"])} ${josa(ROLE_LABEL[role], ["으로", "로"])} 등록했습니다 (${loginId}${className ? `, ${className}` : ""})`,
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
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${ROLE_LABEL[me.role]} · ${p.name}의 잠금을 풀었습니다` });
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
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${ROLE_LABEL[me.role]} · ${p.name}의 비밀번호를 처음으로 되돌렸습니다` });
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
    text: `${ROLE_LABEL[me.role]} · ${josa(p.name, ["을", "를"])} ${josa(statusLabel(status, p.role as Role), ["으로", "로"])} 바꿨습니다`,
  });
  revalidatePath("/d/manage");
}

// 완전히 지우기 — 원장만, 퇴원(퇴사)한 사람만, 이름을 다시 쳐야 한다. 되돌릴 수 없다.
// 로그인 계정(auth.users)을 지우면 profiles 와 그에 매인 것(학생 정보·보호자·답·과제·출제·보고서·영상 요청)이
// DB 에서 함께 지워진다(on delete cascade). 서술형 답 사진은 저장소에서 따로 지우고,
// 기록(audit_log) 글 속 이름은 '지운 사람'으로 바꾼다. 개인정보 삭제 요청에도 이 길을 쓴다.
export async function deletePersonAction(form: FormData) {
  const me = await requireRole("director");
  const id = s(form, "id");
  const tab = s(form, "tab") === "teachers" ? "tab=teachers&" : "";
  const back = (q: string) => redirect(`/d/manage?${tab}view=left&${q}`);
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name, role, status, login_id").eq("id", id).maybeSingle();
  if (!p || id === me.id || p.role === "director" || p.status !== "left") back("err=state");
  if (!sameName(s(form, "confirm"), p!.name)) back("err=name");
  const name = p!.name as string;

  const photos = await allRowsOr<{ photo_path: string }>(() =>
    admin.from("attempts").select("photo_path").eq("student_id", id).not("photo_path", "is", null).order("id"),
  );
  const paths = photos.map((r) => r.photo_path).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) await admin.storage.from("answer-photos").remove(paths.slice(i, i + 100));

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) {
    // auth 계정이 이미 없으면 profiles 만 직접 지운다.
    const { error: e2 } = await admin.from("profiles").delete().eq("id", id);
    if (e2) back("err=fail");
  }

  const lines = await allRowsOr<{ id: number; text: string }>(() => admin.from("audit_log").select("id, text").like("text", `%${name}%`).order("id"));
  for (const l of lines) await admin.from("audit_log").update({ text: l.text.split(name).join("지운 사람") }).eq("id", l.id);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `원장 · ${p!.login_id} 계정과 그 기록을 모두 지웠습니다` });
  revalidatePath("/d/manage");
  back("deleted=1");
}

// 생일(생년월일 여섯 자리) 적기 — 예전에 등록한 학생. 고양이 생일 응원에 쓴다.
export async function setBirthAction(form: FormData) {
  await requireRole("director", "vice");
  const id = s(form, "id");
  const birth = s(form, "birth");
  if (!id || (birth && !isBirth6(birth))) redirect("/d/manage?err=birth");
  const { error } = await createSupabaseAdmin().from("student_details").update({ birth }).eq("student_id", id);
  if (error) redirect("/d/manage?err=birthsql");
  revalidatePath("/d/manage");
  redirect("/d/manage");
}

// 학부모 번호와 출결 문자 받기 — 예전에 번호 없이 등록한 학생도 여기서 적는다. 첫 보호자 한 분을 고친다.
export async function setGuardianAction(form: FormData) {
  await requireRole("director", "vice");
  const id = s(form, "id");
  const phone = s(form, "phone");
  const digits = phone.replace(/\D/g, "");
  if (!id || (phone && !/^01[016789]\d{7,8}$/.test(digits.startsWith("82") ? `0${digits.slice(2)}` : digits))) redirect("/d/manage?err=gphone");
  const admin = createSupabaseAdmin();
  const sms = form.get("smsAttendance") === "on";
  const { data: g } = await admin.from("guardians").select("id").eq("student_id", id).limit(1).maybeSingle();
  const { error } = g
    ? await admin.from("guardians").update({ phone, sms_attendance: sms }).eq("id", g.id)
    : await admin.from("guardians").insert({ student_id: id, phone, sms_attendance: sms });
  if (error) redirect("/d/manage?err=gfail");
  revalidatePath("/d/manage");
  redirect("/d/manage");
}

// 정보 고치기(원장 요청 12-16) — 이름, 학년·학교·반, 생년월일, 학생 휴대폰, 진로, 보호자 한 분과 문자 받기.
// 아이디·비밀번호는 건드리지 않는다. 반을 옮길 때는 반 편성과 같은 정원 규칙을 따른다.
// 바뀐 칸만 활동 기록에 남긴다(값은 남기지 않는다. 기록에 개인정보가 쌓이지 않게).
export async function updatePersonAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const tabQ = s(form, "tab") === "teachers" ? "tab=teachers&" : "";
  const back = (q: string): never => redirect(`/d/manage?${tabQ}${q}`);
  const admin = createSupabaseAdmin();
  const { data: p } = await admin.from("profiles").select("name, role").eq("id", id).maybeSingle();
  if (!p || id === me.id || p.role === "director") back("");
  if (me.role === "vice" && p!.role !== "student") back("");
  const again = (err: string) => back(`edit=${id}&err=${err}#edit`);

  const name = s(form, "name");
  if (!name) again("ename");
  const changed: string[] = [];
  if (name !== p!.name) {
    const { error } = await admin.from("profiles").update({ name }).eq("id", id);
    if (error) again("efail");
    changed.push("이름");
  }

  // 선생님 — 맡을 반(반 편성과 같은 칸). 창에 반 목록이 있었을 때만 맞춘다
  if (p!.role !== "student" && form.has("classPicksShown")) {
    const { changed: moved } = await setTeacherClasses(admin, id, form.getAll("classIds").map(String).filter(Boolean));
    if (moved.length) changed.push(`맡은 반 ${moved.join("·")}`);
  }

  // 선생님 — 역할(강사·부원장)과 쓸 수 있는 메뉴. 원장만(부원장은 위에서 학생만 고칠 수 있다)
  if ((p!.role === "teacher" || p!.role === "vice") && form.has("staffRole")) {
    const role: StaffRole = s(form, "staffRole") === "vice" ? "vice" : "teacher";
    if (role !== p!.role) {
      const { error } = await admin.from("profiles").update({ role }).eq("id", id);
      if (error) again("efail");
      changed.push(`역할 ${ROLE_LABEL[role]}`);
    }
    if (form.has("menusShown")) {
      const off = menuOffFrom(role, form.getAll("menu").map(String));
      const { data: cur } = await admin.from("profiles").select("menu_off").eq("id", id).maybeSingle();
      const before = (cur?.menu_off as string[] | null) ?? [];
      const same = before.length === off.length && off.every((k) => before.includes(k));
      if (!same) {
        const { error } = await admin.from("profiles").update({ menu_off: off }).eq("id", id);
        if (error) again("menusql");
        changed.push("메뉴");
      }
    }
  }

  if (p!.role === "student") {
    const birth = s(form, "birth");
    if (form.has("birth") && birth && !isBirth6(birth)) again("birth");
    const studentPhone = s(form, "studentPhone");
    if (studentPhone && !mobileOf(studentPhone)) again("sphone");
    const phone = s(form, "phone");
    if (phone && !mobileOf(phone)) again("gphone");
    const phoneAlt = s(form, "phoneAlt");

    const { data: before } = await admin.from("student_details").select("*").eq("student_id", id).maybeSingle();
    const old = (before ?? {}) as Record<string, unknown>;
    const classId = s(form, "classId") || null;
    if (classId && classId !== (old.class_id ?? null)) {
      const [{ data: c }, { count }] = await Promise.all([
        admin.from("classes").select("id, capacity").eq("id", classId).maybeSingle(),
        admin.from("student_details").select("student_id", { count: "exact", head: true }).eq("class_id", classId),
      ]);
      if (!c) again("efail");
      const ok = canSeat({ classId: (old.class_id as string) ?? null }, { id: c!.id, count: count ?? 0, capacity: c!.capacity });
      if (!ok.ok) again("full");
    }

    const pickedGrade = pickGrade(s(form, "grade"), s(form, "gradeWas"));
    if (pickedGrade === null) again("efail");
    const base: Record<string, string | boolean | null> = {
      grade: pickedGrade,
      school: s(form, "school"),
      class_id: classId,
      career_hope: s(form, "career"),
      consent_diagnosis: form.get("consentDiagnosis") === "on",
    };
    const extra: Record<string, string> = {};
    if (form.has("birth")) extra.birth = birth;
    if (form.has("studentPhone")) extra.phone = studentPhone;
    const enrolledOn = s(form, "enrolledOn");
    // 창에는 적어 둔 날이 없으면 계정 만든 날(enrolledAuto)이 미리 들어 있다. 그대로 두면 적지 않는다
    const untouched = !old.enrolled_on && enrolledOn === s(form, "enrolledAuto");
    if (form.has("enrolledOn") && !untouched) {
      if (enrolledOn && !/^\d{4}-\d{2}-\d{2}$/.test(enrolledOn)) again("efail");
      extra.enrolled_on = enrolledOn; // 비우면 계정 만든 날로 보인다
    }
    const label: Record<string, string> = { grade: "학년", school: "학교", class_id: "반", career_hope: "진로", consent_diagnosis: "진단 동의", birth: "생년월일", phone: "학생 휴대폰", enrolled_on: "등록일" };
    const next = { ...base, ...extra };
    const blankOf = (k: string) => (k === "class_id" ? null : k === "consent_diagnosis" ? false : "");
    for (const k of Object.keys(next)) if ((old[k] ?? blankOf(k)) !== next[k]) changed.push(label[k]);

    // 늘 있는 칸을 먼저 저장하고, 나중에 더한 칸(생일·학생 휴대폰·등록일)은 하나씩 — 그 SQL 을 아직 안 돌렸으면 그 칸만 건너뛴다.
    const { error } = before
      ? await admin.from("student_details").update(base).eq("student_id", id)
      : await admin.from("student_details").insert({ student_id: id, ...base });
    for (const [k, v] of Object.entries(extra))
      await admin.from("student_details").update({ [k]: k === "enrolled_on" && !v ? null : v }).eq("student_id", id);
    if (error) again("efail");

    // 보호자 — 첫 보호자 한 분(출결 문자가 가는 번호). 아무것도 적지 않았고 원래 없었으면 만들지 않는다.
    const gRow = {
      name: s(form, "guardianName"),
      relation: s(form, "relation"),
      phone,
      phone_alt: phoneAlt,
      sms_attendance: form.get("smsAttendance") === "on",
      sms_notice: form.get("smsNotice") === "on",
    };
    const { data: g } = await admin.from("guardians").select("*").eq("student_id", id).order("id").limit(1).maybeSingle();
    if (g) {
      const gl: Record<string, string> = { name: "보호자 이름", relation: "관계", phone: "보호자 연락처", phone_alt: "보조 연락처", sms_attendance: "출결 문자", sms_notice: "공지 문자" };
      const diff = Object.keys(gRow).filter((k) => (g as Record<string, unknown>)[k] !== gRow[k as keyof typeof gRow]);
      if (diff.length) {
        const { error: gErr } = await admin.from("guardians").update(gRow).eq("id", g.id);
        if (gErr) again("gfail");
        changed.push(...diff.map((k) => gl[k]));
      }
    } else if (gRow.name || gRow.relation || gRow.phone || gRow.phone_alt) {
      const { error: gErr } = await admin.from("guardians").insert({ student_id: id, ...gRow });
      if (gErr) again("gfail");
      changed.push("보호자");
    }
  }

  if (changed.length) {
    await admin.from("audit_log").insert({
      actor_id: me.id,
      text: `${ROLE_LABEL[me.role]} · ${p!.name}의 정보를 고쳤습니다 (${[...new Set(changed)].join(", ")})`,
    });
  }
  revalidatePath("/d/manage");
  back(`saved=${id}`);
}
