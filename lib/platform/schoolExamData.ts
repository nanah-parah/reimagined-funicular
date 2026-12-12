import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Me } from "./session";
import { buildReport, cleanLayout, examTitle, type ReportRound, type Section, type Verdict } from "./schoolExam";

// 학교 기출 데이터 — 모두 서버(서비스 키)에서 읽는다. 부르기 전에 requireRole 로 원장·부원장·선생님을 확인한다.
// 선생님은 맡은 반(담당·함께) 학생의 답안만 보고 넣는다. 시험지와 대비 묶음은 선생님 모두가 함께 쓴다.

export type ExamRow = {
  id: string;
  school: string;
  short: string;
  grade: string;
  year: number;
  semester: number;
  kind: string;
  course: string;
  scope: string;
  layout: Section[];
  pdf_path: string | null;
  memo: string;
  created_at: string;
};
export type ItemRow = {
  id: string;
  exam_id: string;
  no: number;
  kind: string;
  label: string;
  choices: number;
  points: number;
  answer_kind: string;
  unit: string;
  topic: string;
  parah_code: string;
};
export type PrepRow = { id: string; title: string; grade: string; year: number; semester: number; kind: string; course: string; scope: string; created_at: string };
export type FormRow = { id: string; name: string; school: string; layout: Section[] };

const EXAM_COLS = "id, school, short, grade, year, semester, kind, course, scope, layout, pdf_path, memo, created_at";
const ITEM_COLS = "id, exam_id, no, kind, label, choices, points, answer_kind, unit, topic, parah_code";

const fixExam = (e: ExamRow): ExamRow => ({ ...e, layout: cleanLayout(e.layout) });
const fixItem = (i: ItemRow): ItemRow => ({ ...i, points: Number(i.points) || 0 });

// 표가 아직 없으면(SQL 실행 전) ready=false 로 알려 화면이 안내를 띄운다.
export async function examsHome() {
  const admin = createSupabaseAdmin();
  const [ex, it, pr, rd, sh] = await Promise.all([
    admin.from("school_exams").select(EXAM_COLS).order("year", { ascending: false }).order("school"),
    admin.from("school_exam_items").select("exam_id, kind, points"),
    admin.from("exam_preps").select("id, title, grade, year, semester, kind, course, scope, created_at").order("created_at", { ascending: false }),
    admin.from("exam_prep_rounds").select("prep_id, exam_id, ord"),
    admin.from("exam_sheets").select("prep_id, student_id"),
  ]);
  if (ex.error) return { ready: false as const };
  const counts = new Map<string, { obj: number; ans: number; pts: number }>();
  for (const r of (it.data ?? []) as { exam_id: string; kind: string; points: number }[]) {
    const c = counts.get(r.exam_id) ?? { obj: 0, ans: 0, pts: 0 };
    if (r.kind === "객관식") c.obj++;
    else c.ans++;
    c.pts += Number(r.points) || 0;
    counts.set(r.exam_id, c);
  }
  const rounds = (rd.data ?? []) as { prep_id: string; exam_id: string; ord: number }[];
  const sheets = (sh.data ?? []) as { prep_id: string; student_id: string }[];
  return {
    ready: true as const,
    exams: ((ex.data ?? []) as ExamRow[]).map(fixExam),
    counts,
    preps: (pr.data ?? []) as PrepRow[],
    roundsOf: (prepId: string) => rounds.filter((r) => r.prep_id === prepId).length,
    studentsOf: (prepId: string) => new Set(sheets.filter((s) => s.prep_id === prepId).map((s) => s.student_id)).size,
  };
}

export async function examForEdit(id: string) {
  const admin = createSupabaseAdmin();
  const { data: exam } = await admin.from("school_exams").select(EXAM_COLS).eq("id", id).maybeSingle<ExamRow>();
  if (!exam) return null;
  const { data: items } = await admin.from("school_exam_items").select(ITEM_COLS).eq("exam_id", id).order("no");
  const ids = ((items ?? []) as ItemRow[]).map((i) => i.id);
  const { data: answers } = ids.length ? await admin.from("school_exam_answers").select("item_id, answer").in("item_id", ids) : { data: [] };
  const amap = new Map(((answers ?? []) as { item_id: string; answer: string }[]).map((a) => [a.item_id, a.answer]));
  const { count } = await admin.from("exam_sheets").select("id", { count: "exact", head: true }).eq("exam_id", id);
  return {
    exam: fixExam(exam),
    items: ((items ?? []) as ItemRow[]).map(fixItem).map((i) => ({ ...i, answer: amap.get(i.id) ?? "" })),
    sheets: count ?? 0,
  };
}

export async function editorLists() {
  const admin = createSupabaseAdmin();
  const [forms, units, dets, ex, topics] = await Promise.all([
    admin.from("omr_forms").select("id, name, school, layout").order("name"),
    admin.from("exam_units").select("course, ord, name").order("course").order("ord"),
    admin.from("student_details").select("school"),
    admin.from("school_exams").select("school, short"),
    admin.from("school_exam_items").select("unit, topic"),
  ]);
  const schools = new Map<string, string>();
  for (const d of (dets.data ?? []) as { school: string }[]) if (d.school) schools.set(d.school, "");
  for (const e of (ex.data ?? []) as { school: string; short: string }[]) schools.set(e.school, e.short);
  const unitsBy: Record<string, string[]> = {};
  for (const u of (units.data ?? []) as { course: string; name: string }[]) (unitsBy[u.course] ??= []).push(u.name);
  const topicBy: Record<string, string[]> = {};
  for (const t of (topics.data ?? []) as { unit: string; topic: string }[]) {
    if (!t.topic) continue;
    const list = (topicBy[t.unit] ??= []);
    if (!list.includes(t.topic)) list.push(t.topic);
  }
  return {
    forms: ((forms.data ?? []) as FormRow[]).map((f) => ({ ...f, layout: cleanLayout(f.layout) })),
    unitsBy,
    topicBy,
    schools: [...schools.entries()].map(([school, short]) => ({ school, short })).sort((a, b) => a.school.localeCompare(b.school, "ko")),
  };
}

export async function unitOrder(course: string): Promise<string[]> {
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("exam_units").select("name, ord").eq("course", course).order("ord");
  return ((data ?? []) as { name: string }[]).map((u) => u.name);
}

// 선생님이 볼 수 있는 학생. 원장·부원장은 null(모두).
export async function scopeOf(me: Me): Promise<Set<string> | null> {
  if (me.role === "director" || me.role === "vice") return null;
  const admin = createSupabaseAdmin();
  const { data: cls } = await admin.from("classes").select("id").or(`teacher_id.eq.${me.id},co_teacher_id.eq.${me.id}`);
  const ids = ((cls ?? []) as { id: string }[]).map((c) => c.id);
  if (!ids.length) return new Set();
  const { data } = await admin.from("student_details").select("student_id").in("class_id", ids);
  return new Set(((data ?? []) as { student_id: string }[]).map((d) => d.student_id));
}

export type Kid = { id: string; name: string; grade: string; school: string; className: string };

export async function studentsFor(me: Me): Promise<Kid[]> {
  const admin = createSupabaseAdmin();
  const scope = await scopeOf(me);
  const [{ data: people }, { data: dets }, { data: cls }] = await Promise.all([
    admin.from("profiles").select("id, name, status").eq("role", "student").eq("status", "active"),
    admin.from("student_details").select("student_id, grade, school, class_id"),
    admin.from("classes").select("id, name"),
  ]);
  const det = new Map(((dets ?? []) as { student_id: string; grade: string; school: string; class_id: string | null }[]).map((d) => [d.student_id, d]));
  const cname = new Map(((cls ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
  return ((people ?? []) as { id: string; name: string }[])
    .filter((p) => !scope || scope.has(p.id))
    .map((p) => {
      const d = det.get(p.id);
      return { id: p.id, name: p.name, grade: d?.grade ?? "", school: d?.school ?? "", className: d?.class_id ? cname.get(d.class_id) ?? "" : "" };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export async function prepDetail(prepId: string) {
  const admin = createSupabaseAdmin();
  const { data: prep } = await admin.from("exam_preps").select("id, title, grade, year, semester, kind, course, scope, created_at").eq("id", prepId).maybeSingle<PrepRow>();
  if (!prep) return null;
  const { data: rd } = await admin.from("exam_prep_rounds").select("exam_id, ord").eq("prep_id", prepId).order("ord");
  const rounds = (rd ?? []) as { exam_id: string; ord: number }[];
  const examIds = rounds.map((r) => r.exam_id);
  const [{ data: exams }, { data: items }, { data: sheets }] = await Promise.all([
    examIds.length ? admin.from("school_exams").select(EXAM_COLS).in("id", examIds) : Promise.resolve({ data: [] }),
    examIds.length ? admin.from("school_exam_items").select(ITEM_COLS).in("exam_id", examIds).order("no") : Promise.resolve({ data: [] }),
    admin.from("exam_sheets").select("id, exam_id, student_id, taken_on").eq("prep_id", prepId),
  ]);
  const byId = new Map(((exams ?? []) as ExamRow[]).map((e) => [e.id, fixExam(e)]));
  const itemsOf = new Map<string, ItemRow[]>();
  for (const i of ((items ?? []) as ItemRow[]).map(fixItem)) (itemsOf.get(i.exam_id) ?? itemsOf.set(i.exam_id, []).get(i.exam_id)!).push(i);
  return {
    prep,
    rounds: rounds.filter((r) => byId.has(r.exam_id)).map((r) => ({ ord: r.ord, exam: byId.get(r.exam_id)!, items: itemsOf.get(r.exam_id) ?? [] })),
    sheets: (sheets ?? []) as { id: string; exam_id: string; student_id: string; taken_on: string }[],
  };
}

// 점수 한 칸씩(대비 화면의 학생 × 회차 표)
export async function sheetScores(sheetIds: string[], itemsById: Map<string, ItemRow>) {
  if (!sheetIds.length) return new Map<string, { score: number; missed: number; pending: number }>();
  const admin = createSupabaseAdmin();
  const out = new Map<string, { score: number; missed: number; pending: number }>();
  for (let i = 0; i < sheetIds.length; i += 200) {
    const { data } = await admin.from("exam_marks").select("sheet_id, item_id, verdict").in("sheet_id", sheetIds.slice(i, i + 200));
    for (const m of (data ?? []) as { sheet_id: string; item_id: string; verdict: Verdict }[]) {
      const o = out.get(m.sheet_id) ?? { score: 0, missed: 0, pending: 0 };
      if (m.verdict === "correct") o.score += itemsById.get(m.item_id)?.points ?? 0;
      else if (m.verdict === "pending") o.pending++;
      else o.missed++;
      out.set(m.sheet_id, o);
    }
  }
  return out;
}

export async function sheetFor(prepId: string, examId: string, studentId: string) {
  const admin = createSupabaseAdmin();
  const { data: sheet } = await admin.from("exam_sheets").select("id, taken_on").eq("prep_id", prepId).eq("exam_id", examId).eq("student_id", studentId).maybeSingle<{ id: string; taken_on: string }>();
  if (!sheet) return null;
  const { data: marks } = await admin.from("exam_marks").select("item_id, submitted, verdict, overridden, cause").eq("sheet_id", sheet.id);
  return { ...sheet, marks: (marks ?? []) as { item_id: string; submitted: string; verdict: Verdict; overridden: boolean; cause: string | null }[] };
}

// 학생 한 명의 누적 성적표
export async function reportFor(prepId: string, studentId: string) {
  const d = await prepDetail(prepId);
  if (!d) return null;
  const admin = createSupabaseAdmin();
  const mine = d.sheets.filter((s) => s.student_id === studentId);
  const { data: marks } = mine.length
    ? await admin.from("exam_marks").select("sheet_id, item_id, verdict, cause").in("sheet_id", mine.map((s) => s.id))
    : { data: [] };
  const bySheet = new Map<string, Record<string, { verdict: Verdict; cause: string | null }>>();
  for (const m of (marks ?? []) as { sheet_id: string; item_id: string; verdict: Verdict; cause: string | null }[]) {
    (bySheet.get(m.sheet_id) ?? bySheet.set(m.sheet_id, {}).get(m.sheet_id)!)[m.item_id] = { verdict: m.verdict, cause: m.cause };
  }
  const rounds: ReportRound[] = [];
  for (const s of mine) {
    const r = d.rounds.find((x) => x.exam.id === s.exam_id);
    if (!r) continue;
    rounds.push({
      exam: { ...r.exam, items: r.items.map((i) => ({ id: i.id, no: i.no, kind: i.kind, label: i.label, points: i.points, unit: i.unit, topic: i.topic })) },
      ord: r.ord,
      takenOn: s.taken_on,
      marks: bySheet.get(s.id) ?? {},
    });
  }
  const order = await unitOrder(d.prep.course);
  // 원인 후보(사전에 걸린 것만) — 이름표는 오답 원인 스레드의 type_causes 에서. 표가 없으면 비운다.
  const causes: { ref: string; topic: string; code: string; cause: string; name: string }[] = [];
  for (const r of rounds) {
    for (const it of d.rounds.find((x) => x.exam.id === r.exam.id)?.items ?? []) {
      const m = r.marks[it.id];
      if (m && (m.verdict === "wrong") && m.cause) causes.push({ ref: `${r.exam.short || r.exam.school} ${it.label}`, topic: it.topic, code: it.parah_code, cause: m.cause.split("|")[0], name: "" });
    }
  }
  if (causes.length) {
    const codes = [...new Set(causes.map((c) => c.code).filter(Boolean))];
    const { data: names, error } = codes.length ? await admin.from("type_causes").select("code, key, name").in("code", codes) : { data: [], error: null };
    if (!error) {
      const nm = new Map(((names ?? []) as { code: string; key: string; name: string }[]).map((n) => [`${n.code} ${n.key}`, n.name]));
      for (const c of causes) c.name = nm.get(`${c.code} ${c.cause}`) ?? "";
    }
  }
  return { prep: d.prep, report: buildReport(rounds, order), causes: causes.filter((c) => c.name), titles: rounds.map((r) => examTitle(r.exam)) };
}
