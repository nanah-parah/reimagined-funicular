import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Me } from "./session";
import type { Verdict } from "./grading";
import { classesOf } from "./board";
import { itemsOfAssignment } from "./assignmentItems";
import { progressOf, verdictsByRound, type HubAttempt } from "./hub";
import { splitCode } from "./record";
import { allRowsOr } from "./allRows";

// 학생의 집 — 왼쪽 나무(반 → 전체 · 학생)와, 학생 한 명의 탭 여섯에 들어갈 것.
// 강사는 맡은 반(함께 보는 반 포함)만, 원장·부원장은 전부.

export type TreeStudent = { id: string; name: string; school: string; grade: string; login_id: string };
export type TreeClass = { id: string; name: string; schedule: string; students: TreeStudent[] };

export async function hubTree(me: Me): Promise<TreeClass[]> {
  const admin = createSupabaseAdmin();
  const teacher = me.role === "teacher";
  const classes = teacher
    ? await classesOf(me.id)
    : (((await admin.from("classes").select("id, name, schedule").order("name")).data ?? []) as { id: string; name: string; schedule: string }[]);
  const { data: det } = await admin
    .from("student_details")
    .select("student_id, class_id, school, grade, profiles!inner(name, login_id, status)");
  type D = { student_id: string; class_id: string | null; school: string; grade: string; profiles: { name: string; login_id: string; status: string } };
  const ds = ((det ?? []) as unknown as D[]).filter((d) => d.profiles.status !== "left");
  const shape = (d: D): TreeStudent => ({ id: d.student_id, name: d.profiles.name, school: d.school, grade: d.grade, login_id: d.profiles.login_id });
  const out: TreeClass[] = classes.map((c) => ({
    id: c.id,
    name: c.name,
    schedule: c.schedule ?? "",
    students: ds.filter((d) => d.class_id === c.id).map(shape).sort((a, b) => a.name.localeCompare(b.name, "ko")),
  }));
  if (!teacher) {
    const none = ds.filter((d) => !d.class_id || !classes.some((c) => c.id === d.class_id));
    if (none.length) out.push({ id: "none", name: "반 없음", schedule: "", students: none.map(shape) });
  }
  return out;
}

export type HubAssignment = {
  id: string;
  created_at: string;
  title: string;
  due_on: string | null;
  textbook: { id: string; title: string; part: string; subject: string; kind: string; layer: string | null } | null;
  worksheet: { id: string; no: number; category: string; form: string; note: string } | null;
  issue_id: string | null;
  round: number;
  seq_from: string | null;
  seq_to: string | null;
  itemIds: string[];
  done: number;
  total: number;
  rate: number | null;
};

// 출제 — 이 학생이 가진 책 한 권의 한 회차
export type HubIssue = {
  id: string;
  created_at: string;
  round: number;
  latest: boolean; // 이 책의 가장 뒤 회차인가(재출제는 여기서만)
  textbook: { id: string; title: string; part: string; subject: string; kind: string; layer: string | null };
};

export type Hub = {
  attempts: HubAttempt[];
  assignments: HubAssignment[];
  issues: HubIssue[];
  sheetItems: Set<string>;
  sheetOf: Map<string, string>;
  twinSteps: Map<string, number[]>; // 교재 → 그 교재 유형에 준비된 쌍둥이 단계
  types: { code: string; unit: string; name: string }[];
  reports: { period: string; status: string; updated_at: string }[];
};

export async function studentHub(studentId: string, classId: string | null): Promise<Hub> {
  const admin = createSupabaseAdmin();
  const [{ data: at }, { data: asg }, { data: reps }, { data: iss }] = await Promise.all([
    allRowsOr<unknown>(() =>
      admin
        .from("attempts")
        .select("item_id, verdict, created_at, round, items(parah_code, twin_step, textbook_id, seq, book_no, textbooks(title))")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
    ).then((data) => ({ data })),
    admin
      .from("assignments")
      .select(
        "id, created_at, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, issue_id, round, textbook:textbooks(id, title, part, subject, kind, layer), worksheet:worksheets(id, no, category, form, note)"
      )
      .or(classId ? `student_id.eq.${studentId},class_id.eq.${classId}` : `student_id.eq.${studentId}`)
      .order("created_at", { ascending: false })
      .limit(80),
    admin.from("reports").select("period, status, updated_at").eq("student_id", studentId).order("period", { ascending: false }).limit(24),
    admin
      .from("book_issues")
      .select("id, created_at, round, textbook:textbooks(id, title, part, subject, kind, layer)")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
  ]);
  type A = {
    item_id: string; verdict: Verdict; created_at: string; round: number | null;
    items: { parah_code: string; twin_step: number | null; textbook_id: string; seq: string; book_no: string; textbooks: { title: string } | null } | null;
  };
  const attempts: HubAttempt[] = ((at ?? []) as unknown as A[]).map((r) => ({
    item_id: r.item_id,
    verdict: r.verdict,
    created_at: r.created_at,
    code: r.items?.parah_code ?? "",
    twin_step: r.items?.twin_step ?? null,
    textbook_id: r.items?.textbook_id ?? "",
    book: r.items?.textbooks?.title ?? "",
    seq: r.items?.book_no || r.items?.seq || "",
    round: r.round ?? 1,
  }));
  const verdicts = verdictsByRound(attempts);

  type I = Omit<HubIssue, "latest">;
  const issRaw = ((iss ?? []) as unknown as I[]).filter((i) => i.textbook);
  const top = new Map<string, number>();
  for (const i of issRaw) top.set(i.textbook.id, Math.max(top.get(i.textbook.id) ?? 0, i.round));
  const issues: HubIssue[] = issRaw
    .map((i) => ({ ...i, latest: top.get(i.textbook.id) === i.round }))
    .sort((a, b) => a.textbook.title.localeCompare(b.textbook.title, "ko") || a.round - b.round);

  type R = Omit<HubAssignment, "itemIds" | "done" | "total" | "rate" | "round"> & { round: number | null; textbook_id: string | null; worksheet_id: string | null };
  const raw = (asg ?? []) as unknown as R[];
  const sheetItems = new Set<string>();
  const sheetOf = new Map<string, string>();
  const assignments: HubAssignment[] = await Promise.all(
    raw.map(async (a) => {
      const items = await itemsOfAssignment(admin, a);
      const ids = items.map((i) => i.id);
      if (a.worksheet) {
        for (const id of ids) {
          sheetItems.add(id);
          sheetOf.set(id, `학습지 ${String(a.worksheet.no).padStart(2, "0")}`);
        }
      }
      const round = a.round ?? 1;
      return {
        id: a.id, created_at: a.created_at, title: a.title, due_on: a.due_on, textbook: a.textbook, worksheet: a.worksheet,
        issue_id: a.issue_id ?? null, round, seq_from: a.seq_from, seq_to: a.seq_to,
        itemIds: ids, ...progressOf(ids, verdicts, round),
      };
    })
  );

  // 교재마다 준비된 쌍둥이 단계 — 그 교재 문항의 유형에 붙은 쌍둥이
  const bookIds = [...new Set([...assignments.map((a) => a.textbook?.id), ...issues.map((i) => i.textbook.id)].filter(Boolean) as string[])];
  const twinSteps = new Map<string, number[]>();
  if (bookIds.length) {
    const codes = await allRowsOr<{ textbook_id: string; parah_code: string }>(() => admin.from("items").select("textbook_id, parah_code").in("textbook_id", bookIds).is("twin_step", null).order("id"));
    const byBook = new Map<string, Set<string>>();
    for (const c of codes) {
      if (!c.parah_code) continue;
      byBook.set(c.textbook_id, (byBook.get(c.textbook_id) ?? new Set()).add(c.parah_code));
    }
    const all = [...new Set([...byBook.values()].flatMap((s) => [...s]))];
    if (all.length) {
      const tw = await allRowsOr<{ parah_code: string; twin_step: number }>(() => admin.from("items").select("parah_code, twin_step").not("twin_step", "is", null).in("parah_code", all).order("id"));
      const stepsOf = new Map<string, Set<number>>();
      for (const t of tw) stepsOf.set(t.parah_code, (stepsOf.get(t.parah_code) ?? new Set()).add(t.twin_step));
      for (const [b, set] of byBook) {
        const s = new Set<number>();
        for (const c of set) for (const n of stepsOf.get(c) ?? []) s.add(n);
        twinSteps.set(b, [...s].sort());
      }
    }
  }

  // 유형분석 — 최근에 다룬 단원부터 넷까지
  const units: string[] = [];
  for (const r of attempts) {
    const u = splitCode(r.code).unit;
    if (u && !units.includes(u)) units.push(u);
    if (units.length === 4) break;
  }
  const { data: types } = units.length
    ? await admin.from("types").select("code, unit, name").or(units.map((u) => `code.like.${u}-%`).join(",")).order("code")
    : { data: [] };

  return {
    attempts,
    assignments,
    issues,
    sheetItems,
    sheetOf,
    twinSteps,
    types: (types ?? []) as { code: string; unit: string; name: string }[],
    reports: (reps ?? []) as { period: string; status: string; updated_at: string }[],
  };
}
