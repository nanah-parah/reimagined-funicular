import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Verdict } from "./grading";
import { itemState } from "./progress";
import { itemsOfAssignment } from "./assignmentItems";
import { roundKey, verdictsByRound } from "./hub";
import { buildLadder, wrongOrigins, type Ladder, type Twin } from "./rebuild";
import { allRowsOr } from "./allRows";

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

type Now = Omit<BoardStudent, "id" | "name" | "school" | "grade">;
type AttemptRow = { student_id: string; item_id: string; verdict: Verdict; created_at: string; round: number | null; items: { parah_code: string; twin_step: number | null } | null };
type AsgRow = {
  id: string; created_at: string; title: string; seq_from: string | null; seq_to: string | null; due_on: string | null;
  textbook_id: string | null; worksheet_id: string | null; round: number | null; student_id: string | null; class_id: string | null; worksheets: { no: number } | null;
};

// 학생 한 명의 지금. 학생 카드가 쓴다.
export async function studentNow(studentId: string, classId: string | null): Promise<Now> {
  return (await studentsNow([{ id: studentId, classId }])).get(studentId)!;
}

// 반 화면 — 학생 여럿의 지금을 한 번에. 학생마다 따로 묻지 않고, 표마다 한 번씩 모아 읽는다
// (학생 수백 명이어도 요청 수는 학생 수와 상관없이 몇 개).
export async function studentsNow(list: { id: string; classId: string | null }[]): Promise<Map<string, Now>> {
  const out = new Map<string, Now>();
  if (list.length === 0) return out;
  // 주소 길이(학생 id 목록) 때문에 80명씩 나눠 묻는다
  if (list.length > 80) {
    for (let i = 0; i < list.length; i += 80) for (const [k, v] of await studentsNow(list.slice(i, i + 80))) out.set(k, v);
    return out;
  }
  const admin = createSupabaseAdmin();
  const ids = [...new Set(list.map((x) => x.id))];
  const classIds = [...new Set(list.map((x) => x.classId).filter(Boolean) as string[])];

  const [attempts, asgs] = await Promise.all([
    allRowsOr<AttemptRow>(() =>
      admin
        .from("attempts")
        .select("student_id, item_id, verdict, created_at, round, items(parah_code, twin_step)")
        .in("student_id", ids)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
    ),
    // 학생에게 낸 것과 그 반에 낸 것 — 학생마다 가장 최근 하나만 쓴다
    allRowsOr<AsgRow>(
      () =>
        admin
          .from("assignments")
          .select("id, created_at, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, round, student_id, class_id, worksheets(no)")
          .or([`student_id.in.(${ids.join(",")})`, ...(classIds.length ? [`class_id.in.(${classIds.join(",")})`] : [])].join(","))
          .order("created_at", { ascending: false })
          .order("id"),
      5000
    ),
  ]);

  const rowsOf = new Map<string, AttemptRow[]>();
  for (const r of attempts) rowsOf.set(r.student_id, [...(rowsOf.get(r.student_id) ?? []), r]);
  const latestOf = (x: { id: string; classId: string | null }) => asgs.find((a) => a.student_id === x.id || (!!x.classId && a.class_id === x.classId));

  // 단원 이름 — 학생마다 가장 최근 유형 코드
  const lastCode = new Map(list.map((x) => [x.id, (rowsOf.get(x.id) ?? []).find((r) => r.items?.parah_code)?.items?.parah_code ?? ""]));
  const codes = [...new Set([...lastCode.values()].filter(Boolean))];
  // 오답 계단의 씨앗 — 모든 학생의 것을 모아 쌍둥이를 한 번에
  const originsOf = new Map(
    list.map((x) => [
      x.id,
      wrongOrigins((rowsOf.get(x.id) ?? []).map((r) => ({ item_id: r.item_id, code: r.items?.parah_code ?? "", verdict: r.verdict, created_at: r.created_at, twin_step: r.items?.twin_step ?? null }))),
    ])
  );
  const ladderCodes = [...new Set([...originsOf.values()].flatMap((o) => [...o.keys()]))];
  // 과제 문항 — 같은 과제(반 과제)는 한 번만
  const tasks = [...new Map(list.map((x) => latestOf(x)).filter(Boolean).map((a) => [a!.id, a!])).values()];

  const [units, twinRows, taskItems] = await Promise.all([
    codes.length ? admin.from("types").select("code, unit").in("code", codes).then((r) => new Map(((r.data ?? []) as { code: string; unit: string }[]).map((t) => [t.code, t.unit]))) : Promise.resolve(new Map<string, string>()),
    ladderCodes.length
      ? allRowsOr<{ id: string; parah_code: string; twin_step: number; twin_of: string | null }>(() =>
          admin.from("items").select("id, parah_code, twin_step, twin_of").not("twin_step", "is", null).in("parah_code", ladderCodes).order("id")
        )
      : Promise.resolve([]),
    Promise.all(tasks.map(async (a) => [a.id, await itemsOfAssignment(admin, a)] as const)).then((e) => new Map(e)),
  ]);
  const twins: Twin[] = twinRows.map((t) => ({ id: t.id, code: t.parah_code, step: t.twin_step, twin_of: t.twin_of }));

  for (const x of list) {
    const rows = rowsOf.get(x.id) ?? [];
    const verdicts = verdictsByRound(rows);
    const pending = [...verdicts.values()].filter((v) => itemState(v).state === "pending").length;
    const unit = units.get(lastCode.get(x.id) ?? "") ?? "";

    let task: BoardStudent["task"] = null;
    const a = latestOf(x);
    if (a) {
      const items = taskItems.get(a.id) ?? [];
      const done = items.filter((i) => {
        const st = itemState(verdicts.get(roundKey(i.id, a.round ?? 1)) ?? []).state;
        return st !== "open" && st !== "retry";
      }).length;
      const title = a.title || (a.worksheets ? `학습지 ${String(a.worksheets.no).padStart(2, "0")}` : `${a.seq_from}~${a.seq_to}`);
      task = { title, done, total: items.length, due: a.due_on };
    }

    const all: Ladder[] = [];
    for (const [code, ls] of originsOf.get(x.id) ?? new Map()) all.push(buildLadder(code, ls, twins, (id) => verdicts.get(id) ?? []));
    all.sort((p, q) => Number(p.status === "rebuilt") - Number(q.status === "rebuilt") || (p.origin.at < q.origin.at ? 1 : -1));
    out.set(x.id, { unit, task, pending, ladder: all[0] ?? null, ladders: all.filter((l) => l.status !== "rebuilt").length });
  }
  return out;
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
  const nows = await studentsNow(ds.map((d) => ({ id: d.student_id, classId: d.class_id })));
  return Promise.all(
    classes.map(async (c) => ({
      id: c.id,
      name: c.name,
      schedule: c.schedule,
      capacity: c.capacity,
      mine: c.teacher_id === meId ? ("teacher" as const) : ("co" as const),
      students: ds
          .filter((d) => d.class_id === c.id)
          .map((d) => ({
            id: d.student_id,
            name: d.profiles.name,
            school: d.school,
            grade: d.grade,
            ...nows.get(d.student_id)!,
          })),
    }))
  );
}
