"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { ROLE_LABEL, josa, type Role } from "@/lib/platform/accounts";
import { DEFAULT_CAPACITY, canSeat, canTeach } from "@/lib/platform/classes";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh(classId?: string) {
  revalidatePath("/d/manage/classes");
  revalidatePath("/d/manage");
  revalidatePath("/d/my");
  revalidatePath("/t");
  if (classId) redirect(`/d/manage/classes?c=${classId}`);
}

async function log(actorId: string, role: Role, text: string) {
  await createSupabaseAdmin().from("audit_log").insert({ actor_id: actorId, text: `${ROLE_LABEL[role]} — ${text}` });
}

// 담당·함께 보는 선생님으로 고를 수 있는 사람인가
async function teacherOk(admin: ReturnType<typeof createSupabaseAdmin>, id: string | null) {
  if (!id) return true;
  const { data } = await admin.from("profiles").select("role, status").eq("id", id).maybeSingle();
  return Boolean(data && data.status === "active" && canTeach(data.role as Role));
}

export async function createClassAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const name = s(form, "name");
  if (!name) return;
  const admin = createSupabaseAdmin();
  const { data, error } = await admin
    .from("classes")
    .insert({ name, schedule: s(form, "schedule"), capacity: DEFAULT_CAPACITY })
    .select("id")
    .single();
  if (error) redirect(`/d/manage/classes?error=${encodeURIComponent("같은 이름의 반이 있습니다.")}`);
  await log(me.id, me.role, `${josa(name, ["을", "를"])} 새 반으로 만들었습니다`);
  refresh(data!.id);
}

export async function saveClassAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const id = s(form, "id");
  const name = s(form, "name");
  const teacherId = s(form, "teacher") || null;
  const coId = s(form, "co") || null;
  const capacity = Math.max(1, Math.min(30, Number(s(form, "capacity")) || DEFAULT_CAPACITY));
  if (!id || !name) return;
  const admin = createSupabaseAdmin();
  if (!(await teacherOk(admin, teacherId)) || !(await teacherOk(admin, coId))) return;
  const { error } = await admin
    .from("classes")
    .update({ name, schedule: s(form, "schedule"), teacher_id: teacherId, co_teacher_id: coId === teacherId ? null : coId, capacity })
    .eq("id", id);
  if (error) redirect(`/d/manage/classes?c=${id}&error=${encodeURIComponent("저장하지 못했습니다. 같은 이름의 반이 있는지 봐 주세요.")}`);
  await log(me.id, me.role, `${name} 반의 담당과 자리를 저장했습니다`);
  refresh(id);
}

export async function seatStudentAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const classId = s(form, "classId");
  const studentId = s(form, "studentId");
  if (!classId || !studentId) return;
  const admin = createSupabaseAdmin();
  const [{ data: c }, { count }, { data: st }, { data: det }] = await Promise.all([
    admin.from("classes").select("id, name, capacity").eq("id", classId).single(),
    admin.from("student_details").select("student_id", { count: "exact", head: true }).eq("class_id", classId),
    admin.from("profiles").select("name, role").eq("id", studentId).single(),
    admin.from("student_details").select("class_id").eq("student_id", studentId).maybeSingle(),
  ]);
  if (!c || st?.role !== "student") return;
  const ok = canSeat({ classId: det?.class_id ?? null }, { id: c.id, count: count ?? 0, capacity: c.capacity });
  if (!ok.ok) redirect(`/d/manage/classes?c=${classId}&error=${encodeURIComponent(ok.reason)}`);
  if (det) await admin.from("student_details").update({ class_id: classId }).eq("student_id", studentId);
  else await admin.from("student_details").insert({ student_id: studentId, class_id: classId });
  await log(me.id, me.role, `${josa(st.name, ["을", "를"])} ${c.name}에 넣었습니다`);
  refresh(classId);
}

export async function unseatStudentAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const classId = s(form, "classId");
  const studentId = s(form, "studentId");
  const admin = createSupabaseAdmin();
  const { data: st } = await admin.from("profiles").select("name").eq("id", studentId).single();
  const { data: c } = await admin.from("classes").select("name").eq("id", classId).single();
  await admin.from("student_details").update({ class_id: null }).eq("student_id", studentId).eq("class_id", classId);
  if (st && c) await log(me.id, me.role, `${josa(st.name, ["을", "를"])} ${c.name}에서 뺐습니다`);
  refresh(classId);
}

export async function deleteClassAction(form: FormData) {
  const me = await requireRole("director");
  const id = s(form, "id");
  const admin = createSupabaseAdmin();
  const { count } = await admin.from("student_details").select("student_id", { count: "exact", head: true }).eq("class_id", id);
  if (count) redirect(`/d/manage/classes?c=${id}&error=${encodeURIComponent("학생이 있는 반은 지울 수 없습니다. 먼저 학생을 옮겨 주세요.")}`);
  const { data: c } = await admin.from("classes").select("name").eq("id", id).single();
  await admin.from("classes").delete().eq("id", id);
  if (c) await log(me.id, me.role, `${c.name} 반을 지웠습니다`);
  refresh();
  redirect("/d/manage/classes");
}
