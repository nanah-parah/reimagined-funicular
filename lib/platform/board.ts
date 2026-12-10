import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Verdict } from "./grading";
import { itemState } from "./progress";
import { itemsOfAssignment } from "./assignmentItems";
import { roundKey, verdictsByRound } from "./hub";
import { buildLadder, wrongOrigins, type Ladder, type Twin } from "./rebuild";

// 「내 반」 한 장에 놓일 것 — 원장·부원장·강사가 같은 모양으로 본다.
// 서비스 키로 읽으므로, 부르기 전에 그 사람이 보는 반만 넘긴다.

export type BoardStudent = {
  id: string;
  name: string;
  school: string;
  grade: string;
  unit: string; // 최근 답을 놓은 단원
  task: { title: string; done: number; total: number; due: string | null } | null;
  pending: number; // 선생님 확인을 기다리는 답
  ladder: Ladder | null; // 가장 최근의 오답 계단
  ladders: number;
};

export type BoardClass = {
  id: string;
  name: string;
  schedule: string;
  capacity: number;
  mine: "teacher" | "co";
  students: BoardStudent[];
};

type Klass = { id: string; name: string; schedule: string; capacity: number; teacher_id: string | null; co_teacher_id: string | null };

export async function classesOf(meId: string): Promise<Klass[]> {
  const admin = createSupabaseAdmin();
  const { data } = await admin
    .from("classes")
    .select("id, name, schedule, capacity, teacher_id, co_teacher_id")
    .or(`teacher_id.eq.${meId},co_teacher_id.eq.${meId}`)
    .order("name");
  return (data ?? []) as Klass[];
}

// 학생 한 명의 지금. 반 화면과 학생 카드가 같이 쓴다.
export async function studentNow(studentId: string, classId: string | null): Promise<Omit<BoardStudent, "id" | "name" | "school" | "grade">> {
  const admin = createSupabaseAdmin();
  const [{ data: attempts }, { data: asg }] = await Promise.all([
    admin
      .from("attempts")
      .select("item_id, verdict, created_at, round, items(parah_code, twin_step)")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(2000),
    admin
      .from("assignments")
      .select("id, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, round, worksheets(no)")
      .or(classId ? `student_id.eq.${studentId},class_id.eq.${classId}` : `student_id.eq.${studentId}`)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  type A = { item_id: string; verdict: Verdict; created_at: string; round: number | null; items: { parah_code: string; twin_step: number | null } | null };
  const rows = (attempts ?? []) as unknown as A[];
  const verdicts = verdictsByRound(rows);

  const pending = [...verdicts.values()].filter((v) => itemState(v).state === "pending").length;

  // 단원 — 가장 최근 시도의 유형 코드에서
  const lastCode = rows.find((r) => r.items?.parah_code)?.items?.parah_code ?? "";
  let unit = "";
  if (lastCode) {
    const { data: t } = await admin.from("types").select("unit").eq("code", lastCode).maybeSingle();
    unit = (t?.unit as string) ?? "";
  }

  // 과제 — 가장 최근 것
  let task: BoardStudent["task"] = null;
  const a = (asg ?? [])[0] as unknown as
    | { id: string; title: string; seq_from: string | null; seq_to: string | null; due_on: string | null; textbook_id: string | null; worksheet_id: string | null; round: number | null; worksheets: { no: number } | null }
    | undefined;
  if (a) {
    const items = await itemsOfAssignment(admin, a);
    const done = items.filter((i) => {
      const s = itemState(verdicts.get(roundKey(i.id, a.round ?? 1)) ?? []).state;
      return s !== "open" && s !== "retry";
    }).length;
    const title = a.title || (a.worksheets ? `학습지 ${String(a.worksheets.no).padStart(2, "0")}` : `${a.seq_from}–${a.seq_to}`);
    task = { title, done, total: items.length, due: a.due_on };
  }

  // 오답 계단
  const origins = wrongOrigins(
    rows.map((r) => ({ item_id: r.item_id, code: r.items?.parah_code ?? "", verdict: r.verdict, created_at: r.created_at, twin_step: r.items?.twin_step ?? null }))
  );
  let ladder: Ladder | null = null;
  const all: Ladder[] = [];
  if (origins.size) {
    const { data: tw } = await admin
      .from("items")
      .select("id, parah_code, twin_step, twin_of")
      .not("twin_step", "is", null)
      .in("parah_code", [...origins.keys()]);
    const twins: Twin[] = (tw ?? []).map((t) => ({ id: t.id, code: t.parah_code, step: t.twin_step, twin_of: t.twin_of }));
    for (const [code, list] of origins) all.push(buildLadder(code, list, twins, (id) => verdicts.get(id) ?? []));
    all.sort((x, y) => Number(x.status === "rebuilt") - Number(y.status === "rebuilt") || (x.origin.at < y.origin.at ? 1 : -1));
    ladder = all[0] ?? null;
  }
  return { unit, task, pending, ladder, ladders: all.filter((l) => l.status !== "rebuilt").length };
}

export async function classBoard(meId: string): Promise<BoardClass[]> {
  const admin = createSupabaseAdmin();
  const classes = await classesOf(meId);
  if (classes.length === 0) return [];
  const { data: details } = await admin
    .from("student_details")
    .select("student_id, class_id, school, grade, profiles!inner(name, status)")
    .in("class_id", classes.map((c) => c.id));
  type D = { student_id: string; class_id: string; school: string; grade: string; profiles: { name: string; status: string } };
  const ds = ((details ?? []) as unknown as D[]).filter((d) => d.profiles.status !== "left");
  return Promise.all(
    classes.map(async (c) => ({
      id: c.id,
      name: c.name,
      schedule: c.schedule,
      capacity: c.capacity,
      mine: c.teacher_id === meId ? ("teacher" as const) : ("co" as const),
      students: await Promise.all(
        ds
          .filter((d) => d.class_id === c.id)
          .map(async (d) => ({
            id: d.student_id,
            name: d.profiles.name,
            school: d.school,
            grade: d.grade,
            ...(await studentNow(d.student_id, c.id)),
          }))
      ),
    }))
  );
}
