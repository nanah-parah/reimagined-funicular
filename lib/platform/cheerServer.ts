import "server-only";
import { cookies } from "next/headers";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { meetsOn } from "./attendance";
import { classesOf } from "./board";
import { enterMoment, type EnterMoment, type ExamPeriod } from "./cheer";
import type { Me } from "./session";

// 고양이 응원 — 서버 쪽. 학생이 들어올 때 무엇을 띄울지 고르고,
// 선생님이 일을 끝낸 순간에는 짧은 쪽지(쿠키 p_cheer, 2분)를 남긴다. 화면이 읽고 바로 지운다.

export type StaffCheer = "grade" | "issue" | "attend";

export async function leaveStaffCheer(kind: StaffCheer) {
  try {
    (await cookies()).set("p_cheer", kind, { path: "/", maxAge: 120, sameSite: "lax", httpOnly: false });
  } catch {
    // 쿠키를 쓸 수 없는 자리면 응원만 빠진다. 일은 그대로.
  }
}

const kstToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

// 학생이 오늘 화면에 들어올 때 띄울 응원. SQL(시험기간 표·생일 칸)을 아직 안 돌렸으면 그 부분만 빠진다.
export async function enterCheerFor(studentId: string): Promise<{ moment: EnterMoment; note: string } | null> {
  try {
    const admin = createSupabaseAdmin();
    const today = kstToday();
    const first = await admin.from("student_details").select("school, grade, class_id, birth").eq("student_id", studentId).maybeSingle();
    const det = (first.error
      ? (await admin.from("student_details").select("school, grade, class_id").eq("student_id", studentId).maybeSingle()).data
      : first.data) as { school: string; grade: string; class_id: string | null; birth?: string } | null;
    const [klass, exams, came] = await Promise.all([
      det?.class_id ? admin.from("classes").select("schedule").eq("id", det.class_id).maybeSingle() : Promise.resolve({ data: null }),
      det?.school
        ? admin.from("exam_periods").select("school, grades, term, starts, ends, lead_days").lte("starts", addDaysIso(today, 31)).gte("ends", today)
        : Promise.resolve({ data: [] }),
      admin.from("attendance").select("in_at").eq("student_id", studentId).eq("day", today).maybeSingle(),
    ]);
    return enterMoment({
      today,
      birth: det?.birth ?? "",
      schedule: (klass.data as { schedule: string } | null)?.schedule ?? "",
      school: det?.school ?? "",
      grade: det?.grade ?? "",
      exams: ((exams.data ?? []) as ExamPeriod[]).map((e) => ({ ...e, grades: e.grades ?? [] })),
      cameIn: !!(came.data as { in_at: string | null } | null)?.in_at,
    });
  } catch {
    return null;
  }
}

function addDaysIso(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 오늘 수업이 있는 반(이 사람이 보는 반)의 재원생이 모두 등원 또는 결석으로 찍혔는가
export async function attendanceAllMarked(me: Me): Promise<boolean> {
  const admin = createSupabaseAdmin();
  const today = kstToday();
  const classes = me.role === "teacher"
    ? await classesOf(me.id)
    : (((await admin.from("classes").select("id, schedule")).data ?? []) as { id: string; schedule: string }[]);
  const todays = classes.filter((c) => meetsOn(c.schedule ?? "", today)).map((c) => c.id);
  if (!todays.length) return false;
  const { data: dets } = await admin.from("student_details").select("student_id").in("class_id", todays);
  const ids = ((dets ?? []) as { student_id: string }[]).map((d) => d.student_id);
  if (!ids.length) return false;
  const [{ data: active }, { data: marks }] = await Promise.all([
    admin.from("profiles").select("id").in("id", ids).eq("status", "active"),
    admin.from("attendance").select("student_id, in_at, absent").eq("day", today).in("student_id", ids),
  ]);
  const need = ((active ?? []) as { id: string }[]).map((p) => p.id);
  const done = new Set(((marks ?? []) as { student_id: string; in_at: string | null; absent: boolean }[]).filter((m) => m.in_at || m.absent).map((m) => m.student_id));
  return need.length > 0 && need.every((id) => done.has(id));
}
