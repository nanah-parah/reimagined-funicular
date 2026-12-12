import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { classesOf } from "./board";
import type { Me } from "./session";
import { isEssay, parseSteps } from "./essay";
import { solutionsFor } from "./solutionData";
import { settlePending } from "./settle";

// 채점함 — 정답이 없는 문항의 답(채점기가 판정할 수 없는 것)만 남는다. 서비스 키로 읽는다.
// 강사는 담당 반(함께 보는 반 포함) 학생 것만. 원장·부원장은 모두.

export type Queued = {
  id: number;
  created_at: string;
  student: { id: string; name: string };
  item: { id: string; label: string; kind: string; code: string; essay: boolean };
  submitted: string;
  photo: boolean;
  verdict: string;
  score: number | null;
  graded_at: string | null;
};

// 이 사람이 채점할 수 있는 학생들. null = 모두.
export async function gradableStudents(me: Me): Promise<string[] | null> {
  if (me.role !== "teacher") return null;
  const mine = await classesOf(me.id);
  if (mine.length === 0) return [];
  const { data } = await createSupabaseAdmin().from("student_details").select("student_id").in("class_id", mine.map((k) => k.id));
  return ((data ?? []) as { student_id: string }[]).map((d) => d.student_id);
}

type Row = {
  id: number; created_at: string; student_id: string; item_id: string; submitted: string; photo_path: string | null; verdict: string; score: number | null; graded_at: string | null;
  profiles: { name: string } | null;
  items: { seq: string; book_no: string; answer_kind: string; parah_code: string; step_points: string; textbooks: { title: string } | null } | null;
};
const SEL = "id, created_at, student_id, item_id, submitted, photo_path, verdict, score, graded_at, profiles!attempts_student_id_fkey(name), items(seq, book_no, answer_kind, parah_code, step_points, textbooks(title))";

function shape(r: Row): Queued {
  const it = r.items;
  return {
    id: r.id,
    created_at: r.created_at,
    student: { id: r.student_id, name: r.profiles?.name ?? "" },
    item: { id: r.item_id, label: `${it?.textbooks?.title ?? ""} ${it?.book_no || it?.seq || ""}`.trim(), kind: it?.answer_kind ?? "", code: it?.parah_code ?? "", essay: isEssay(it?.answer_kind ?? "", it?.step_points) },
    submitted: r.submitted,
    photo: Boolean(r.photo_path),
    verdict: r.verdict,
    score: r.score,
    graded_at: r.graded_at,
  };
}

export async function queue(students: string[] | null, done: boolean): Promise<Queued[]> {
  if (students && students.length === 0) return [];
  let q = createSupabaseAdmin().from("attempts").select(SEL);
  q = done ? q.not("graded_at", "is", null).order("graded_at", { ascending: false }).limit(40) : q.eq("verdict", "pending").order("created_at").limit(300);
  if (students) q = q.in("student_id", students);
  const { data } = await q;
  let rows = (data ?? []) as unknown as Row[];
  if (!done) {
    // 정답이 있는 답은 채점기가 끝낸다 — 남는 것은 정답이 없는 문항뿐
    const settled = await settlePending(rows);
    rows = rows.filter((r) => !settled.has(r.id));
  }
  return rows.map(shape);
}

export type Detail = Queued & {
  answer: string;
  steps: number[];
  stepScores: string;
  wrongPath: string;
  comment: string;
  typeName: string;
  paths: string[];
  photoUrl: string | null;
  body: string | null;
  teacherSol: string | null; // 선생님용 해설 — 채점할 때 옆에 두고 본다
  earlier: { submitted: string; verdict: string; created_at: string }[];
};

export async function detail(id: number, students: string[] | null): Promise<Detail | null> {
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("attempts").select(`${SEL}, step_scores, wrong_path, comment`).eq("id", id).maybeSingle();
  if (!data) return null;
  const r = data as unknown as Row & { step_scores: string; wrong_path: string; comment: string };
  if (students && !students.includes(r.student_id)) return null;
  const base = shape(r);
  const [{ data: key }, { data: type }, { data: body }, { data: earlier }, photo, sol] = await Promise.all([
    admin.from("item_answers").select("answer").eq("item_id", r.item_id).maybeSingle(),
    r.items?.parah_code ? admin.from("types").select("name, wrong_paths").eq("code", r.items.parah_code).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("item_bodies").select("body").eq("item_id", r.item_id).maybeSingle(),
    admin.from("attempts").select("submitted, verdict, created_at").eq("student_id", r.student_id).eq("item_id", r.item_id).neq("id", id).order("created_at"),
    r.photo_path ? admin.storage.from("answer-photos").createSignedUrl(r.photo_path, 60 * 30) : Promise.resolve({ data: null }),
    solutionsFor([r.item_id], "teacher"),
  ]);
  const t = type as { name: string; wrong_paths: string } | null;
  return {
    ...base,
    answer: (key?.answer as string) ?? "",
    steps: parseSteps(r.items?.step_points),
    stepScores: r.step_scores ?? "",
    wrongPath: r.wrong_path ?? "",
    comment: r.comment ?? "",
    typeName: t?.name ?? "",
    paths: (t?.wrong_paths ?? "").split("/").map((p) => p.trim()).filter(Boolean),
    photoUrl: (photo as { data: { signedUrl: string } | null }).data?.signedUrl ?? null,
    body: (body?.body as string) ?? null,
    teacherSol: sol.get(r.item_id) ?? null,
    earlier: (earlier ?? []) as { submitted: string; verdict: string; created_at: string }[],
  };
}
