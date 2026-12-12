"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { ROLE_LABEL } from "@/lib/platform/accounts";
import { isCourse } from "@/lib/platform/courses";
import { ANSWER_KINDS } from "@/lib/platform/grading";
import { cleanLayout, EXAM_KINDS, GRADES, ITEM_KINDS, markOf, prepTitle, shortSchool, trapCause, type Verdict } from "@/lib/platform/schoolExam";
import { scopeOf } from "@/lib/platform/schoolExamData";

// 학교 기출 — 원장·부원장·선생님. 시험지·대비 묶음은 함께 쓰고, 답안은 선생님이 맡은 반 학생만.
const STAFF = ["director", "vice", "teacher"] as const;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const baseOf = (role: string) => (role === "teacher" ? "/t/exams" : "/d/exams");
const log = (actor: string, text: string) => createSupabaseAdmin().from("audit_log").insert({ actor_id: actor, text });

// ───────── 시험지 ─────────
type Payload = {
  id?: string;
  school: string;
  short: string;
  grade: string;
  year: number;
  semester: number;
  kind: string;
  course: string;
  scope: string;
  memo: string;
  layout: unknown;
  items: { no: number; kind: string; label: string; choices: number; points: number; answer_kind: string; answer: string; unit: string; topic: string; parah_code: string }[];
  saveForm?: string;
};

export async function saveExamAction(_: unknown, form: FormData): Promise<{ error?: string; id?: string }> {
  const me = await requireRole(...STAFF);
  let p: Payload;
  try {
    p = JSON.parse(s(form, "payload"));
  } catch {
    return { error: "내용을 읽지 못했습니다. 다시 저장하기." };
  }
  const school = String(p.school ?? "").trim().slice(0, 40);
  if (!school) return { error: "학교 이름 없음" };
  if (!(GRADES as readonly string[]).includes(p.grade)) return { error: "학년 고르기" };
  if (!(EXAM_KINDS as readonly string[]).includes(p.kind)) return { error: "중간·기말 고르기" };
  if (![1, 2].includes(Number(p.semester))) return { error: "학기 고르기" };
  const year = Number(p.year);
  if (!(year >= 2000 && year <= 2100)) return { error: "연도 확인" };
  if (p.course && !isCourse(p.course)) return { error: "과정 확인" };
  const layout = cleanLayout(p.layout);
  const items = (Array.isArray(p.items) ? p.items : []).slice(0, 120).map((it, i) => ({
    no: i + 1,
    kind: (ITEM_KINDS as readonly string[]).includes(it.kind) ? it.kind : "객관식",
    label: String(it.label ?? i + 1).slice(0, 8) || String(i + 1),
    choices: Math.max(2, Math.min(10, Math.round(Number(it.choices) || 5))),
    points: Math.max(0, Math.min(100, Math.round((Number(it.points) || 0) * 100) / 100)),
    answer_kind: it.kind === "객관식" ? "객관식" : (ANSWER_KINDS as readonly string[]).includes(it.answer_kind) ? it.answer_kind : "수",
    answer: String(it.answer ?? "").trim().slice(0, 200),
    unit: String(it.unit ?? "").trim().slice(0, 40),
    topic: String(it.topic ?? "").trim().slice(0, 60),
    parah_code: String(it.parah_code ?? "").trim().slice(0, 20),
  }));
  if (!items.length) return { error: "문항이 없습니다. OMR 구성부터." };
  if (new Set(items.map((i) => i.label)).size !== items.length) return { error: "같은 번호가 두 번 있습니다. 번호 확인." };

  const admin = createSupabaseAdmin();
  const row = {
    school,
    short: String(p.short ?? "").trim().slice(0, 12) || shortSchool(school),
    grade: p.grade,
    year,
    semester: Number(p.semester),
    kind: p.kind,
    course: p.course ?? "",
    scope: String(p.scope ?? "").trim().slice(0, 120),
    memo: String(p.memo ?? "").trim().slice(0, 400),
    layout,
  };
  let id = p.id ?? "";
  if (id) {
    const { error } = await admin.from("school_exams").update(row).eq("id", id);
    if (error) return { error: /duplicate|unique/.test(error.message) ? "같은 학교·학년·연도·시험이 이미 있습니다." : "저장하지 못했습니다." };
  } else {
    const { data, error } = await admin.from("school_exams").insert({ ...row, created_by: me.id }).select("id").single();
    if (error) {
      if (/school_exams/.test(error.message) && /exist|relation/.test(error.message)) return { error: "학교 기출 표가 아직 없습니다. 9_학교기출_OMR_성적표.sql 먼저 실행." };
      return { error: /duplicate|unique/.test(error.message) ? "같은 학교·학년·연도·시험이 이미 있습니다." : "저장하지 못했습니다." };
    }
    id = data.id as string;
  }

  // 문항: 번호(no)로 맞춰 고친다. 이미 입력한 답안이 있으면 그 줄은 지우지 않고 남긴다.
  const { data: old } = await admin.from("school_exam_items").select("id, no").eq("exam_id", id);
  const oldBy = new Map(((old ?? []) as { id: string; no: number }[]).map((o) => [o.no, o.id]));
  const upRows = items.map((it) => ({ exam_id: id, no: it.no, kind: it.kind, label: it.label, choices: it.choices, points: it.points, answer_kind: it.answer_kind, unit: it.unit, topic: it.topic, parah_code: it.parah_code }));
  const { data: saved, error: upErr } = await admin.from("school_exam_items").upsert(upRows, { onConflict: "exam_id,no" }).select("id, no");
  if (upErr) return { error: "문항을 저장하지 못했습니다." };
  const extra = [...oldBy.entries()].filter(([no]) => no > items.length).map(([, iid]) => iid);
  if (extra.length) await admin.from("school_exam_items").delete().in("id", extra);
  const idByNo = new Map(((saved ?? []) as { id: string; no: number }[]).map((r) => [r.no, r.id]));
  const withAns = items.filter((it) => it.answer).map((it) => ({ item_id: idByNo.get(it.no)!, answer: it.answer }));
  const noAns = items.filter((it) => !it.answer).map((it) => idByNo.get(it.no)!);
  if (withAns.length) await admin.from("school_exam_answers").upsert(withAns, { onConflict: "item_id" });
  if (noAns.length) await admin.from("school_exam_answers").delete().in("item_id", noAns);

  // 정답을 고쳤으면 이미 넣은 답안도 다시 채점(선생님이 바꾼 판정은 그대로)
  await regradeExam(id);

  if (p.saveForm && String(p.saveForm).trim()) {
    await admin.from("omr_forms").insert({ name: String(p.saveForm).trim().slice(0, 40), school, layout, created_by: me.id });
  }
  await log(me.id, `${ROLE_LABEL[me.role]} · 학교 기출 ${p.id ? "고침" : "등록"}: ${school} ${year} ${p.grade} ${p.semester}학기 ${p.kind}`);
  revalidatePath(baseOf(me.role));
  return { id };
}

async function regradeExam(examId: string) {
  const admin = createSupabaseAdmin();
  const { data: sheets } = await admin.from("exam_sheets").select("id").eq("exam_id", examId);
  const sheetIds = ((sheets ?? []) as { id: string }[]).map((x) => x.id);
  if (!sheetIds.length) return;
  const { items, answers, traps } = await keyOf(examId);
  const { data: marks } = await admin.from("exam_marks").select("sheet_id, item_id, submitted, verdict, overridden").in("sheet_id", sheetIds);
  const rows = ((marks ?? []) as { sheet_id: string; item_id: string; submitted: string; verdict: Verdict; overridden: boolean }[])
    .filter((m) => items.has(m.item_id))
    .map((m) => {
      const it = items.get(m.item_id)!;
      const auto = markOf(it, answers.get(m.item_id) ?? "", m.submitted);
      const verdict = m.overridden && auto !== "blank" ? m.verdict : auto;
      return { sheet_id: m.sheet_id, item_id: m.item_id, submitted: m.submitted, verdict, overridden: m.overridden && auto !== "blank", cause: verdict === "wrong" ? trapCause(it, answers.get(m.item_id) ?? "", m.submitted, traps.get(m.item_id) ?? []) : null };
    });
  for (let i = 0; i < rows.length; i += 500) await admin.from("exam_marks").upsert(rows.slice(i, i + 500), { onConflict: "sheet_id,item_id" });
}

async function keyOf(examId: string) {
  const admin = createSupabaseAdmin();
  const { data: its } = await admin.from("school_exam_items").select("id, kind, answer_kind, label").eq("exam_id", examId).order("no");
  const list = (its ?? []) as { id: string; kind: string; answer_kind: string; label: string }[];
  const ids = list.map((i) => i.id);
  const [{ data: ans }, trapsRes] = await Promise.all([
    ids.length ? admin.from("school_exam_answers").select("item_id, answer").in("item_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? admin.from("school_exam_traps").select("item_id, value, cause").in("item_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const traps = new Map<string, { value: string; cause: string }[]>();
  for (const t of (trapsRes.data ?? []) as { item_id: string; value: string; cause: string }[]) (traps.get(t.item_id) ?? traps.set(t.item_id, []).get(t.item_id)!).push(t);
  return {
    list,
    items: new Map(list.map((i) => [i.id, i])),
    answers: new Map(((ans ?? []) as { item_id: string; answer: string }[]).map((a) => [a.item_id, a.answer])),
    traps,
  };
}

export async function deleteExamAction(form: FormData) {
  const me = await requireRole(...STAFF);
  const id = s(form, "id");
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("school_exams").select("school, year, grade, semester, kind, pdf_path").eq("id", id).maybeSingle();
  if (data) {
    if (data.pdf_path) await admin.storage.from("school-exams").remove([data.pdf_path]);
    await admin.from("school_exams").delete().eq("id", id);
    await log(me.id, `${ROLE_LABEL[me.role]} · 학교 기출 지움: ${data.school} ${data.year} ${data.grade} ${data.semester}학기 ${data.kind}`);
  }
  revalidatePath(baseOf(me.role));
  redirect(baseOf(me.role));
}

// 원본 시험지: 브라우저가 보관함에 바로 올린다(4MB 넘는 스캔도). 서버는 잠깐 쓰는 올리기 표만 준다.
export async function pdfUploadAction(examId: string, fileName: string): Promise<{ path?: string; token?: string; error?: string }> {
  await requireRole(...STAFF);
  const ext = (fileName.match(/\.(pdf|png|jpe?g)$/i)?.[1] ?? "pdf").toLowerCase();
  const path = `${examId}/${Date.now()}.${ext}`;
  const { data, error } = await createSupabaseAdmin().storage.from("school-exams").createSignedUploadUrl(path);
  if (error || !data) return { error: "보관함이 아직 없습니다. SQL 실행 확인." };
  return { path, token: data.token };
}

export async function pdfSetAction(examId: string, path: string): Promise<{ ok: boolean }> {
  const me = await requireRole(...STAFF);
  if (!path.startsWith(`${examId}/`)) return { ok: false };
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("school_exams").select("pdf_path").eq("id", examId).maybeSingle();
  if (data?.pdf_path && data.pdf_path !== path) await admin.storage.from("school-exams").remove([data.pdf_path]);
  await admin.from("school_exams").update({ pdf_path: path }).eq("id", examId);
  revalidatePath(baseOf(me.role));
  return { ok: true };
}

export async function deleteFormAction(form: FormData) {
  const me = await requireRole(...STAFF);
  await createSupabaseAdmin().from("omr_forms").delete().eq("id", s(form, "id"));
  revalidatePath(baseOf(me.role));
}

// ───────── 단원 묶음 ─────────
export async function saveUnitsAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const course = s(form, "course");
  if (!isCourse(course)) redirect("/d/exams/units?err=course");
  const names = [...new Set(s(form, "names").split(/\n/).map((x) => x.trim().replace(/^[A-Z][\s.)·]+/, "")).filter(Boolean))].slice(0, 26);
  const admin = createSupabaseAdmin();
  await admin.from("exam_units").delete().eq("course", course);
  if (names.length) await admin.from("exam_units").insert(names.map((name, i) => ({ course, ord: i + 1, name })));
  await log(me.id, `${ROLE_LABEL[me.role]} · 기출 단원 묶음 고침: ${course} ${names.length}개`);
  revalidatePath("/d/exams/units");
  redirect(`/d/exams/units?c=${encodeURIComponent(course)}&ok=1`);
}

// ───────── 시험 대비 묶음 ─────────
export async function savePrepAction(form: FormData) {
  const me = await requireRole(...STAFF);
  const base = baseOf(me.role);
  const grade = s(form, "grade");
  const semester = Number(s(form, "semester"));
  const kind = s(form, "kind");
  const year = Number(s(form, "year"));
  const course = s(form, "course");
  if (!(GRADES as readonly string[]).includes(grade) || ![1, 2].includes(semester) || !(EXAM_KINDS as readonly string[]).includes(kind) || !(year >= 2000)) redirect(`${base}?err=prep`);
  const exams = form.getAll("exam").map(String).filter(Boolean);
  const admin = createSupabaseAdmin();
  const { data, error } = await admin
    .from("exam_preps")
    .insert({ title: s(form, "title") || prepTitle(grade, semester, kind), grade, year, semester, kind, course: isCourse(course) ? course : "", scope: s(form, "scope").slice(0, 120), created_by: me.id })
    .select("id")
    .single();
  if (error || !data) redirect(`${base}?err=${error && /exam_preps/.test(error.message) ? "sql" : "fail"}`);
  if (exams.length) await admin.from("exam_prep_rounds").insert(exams.map((exam_id, i) => ({ prep_id: data.id, exam_id, ord: i + 1 })));
  await log(me.id, `${ROLE_LABEL[me.role]} · 시험 대비 만듦: ${s(form, "title") || prepTitle(grade, semester, kind)}`);
  revalidatePath(base);
  redirect(`${base}/p/${data.id}`);
}

export async function editPrepAction(form: FormData) {
  const me = await requireRole(...STAFF);
  const base = baseOf(me.role);
  const id = s(form, "id");
  const admin = createSupabaseAdmin();
  const op = s(form, "op");
  if (op === "meta") {
    await admin.from("exam_preps").update({ title: s(form, "title").slice(0, 60), scope: s(form, "scope").slice(0, 120), course: isCourse(s(form, "course")) ? s(form, "course") : "" }).eq("id", id);
  } else if (op === "add") {
    const exam = s(form, "exam");
    const { data: rd } = await admin.from("exam_prep_rounds").select("ord").eq("prep_id", id).order("ord", { ascending: false }).limit(1);
    const next = ((rd ?? [])[0]?.ord ?? 0) + 1;
    if (exam) await admin.from("exam_prep_rounds").upsert({ prep_id: id, exam_id: exam, ord: next }, { onConflict: "prep_id,exam_id" });
  } else if (op === "remove") {
    await admin.from("exam_prep_rounds").delete().eq("prep_id", id).eq("exam_id", s(form, "exam"));
  } else if (op === "up" || op === "down") {
    const { data: rd } = await admin.from("exam_prep_rounds").select("exam_id, ord").eq("prep_id", id).order("ord");
    const list = ((rd ?? []) as { exam_id: string }[]).map((r) => r.exam_id);
    const i = list.indexOf(s(form, "exam"));
    const j = op === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < list.length) {
      [list[i], list[j]] = [list[j], list[i]];
      await admin.from("exam_prep_rounds").upsert(list.map((exam_id, k) => ({ prep_id: id, exam_id, ord: k + 1 })), { onConflict: "prep_id,exam_id" });
    }
  } else if (op === "delete") {
    if (me.role === "teacher") redirect(`${base}/p/${id}`);
    await admin.from("exam_preps").delete().eq("id", id);
    await log(me.id, `${ROLE_LABEL[me.role]} · 시험 대비 지움`);
    revalidatePath(base);
    redirect(base);
  }
  revalidatePath(`${base}/p/${id}`);
  redirect(`${base}/p/${id}`);
}

// ───────── OMR 답안 ─────────
export async function saveSheetAction(_: unknown, form: FormData): Promise<{ error?: string; saved?: number }> {
  const me = await requireRole(...STAFF);
  const prepId = s(form, "prep");
  const examId = s(form, "exam");
  const studentId = s(form, "student");
  const takenOn = /^\d{4}-\d{2}-\d{2}$/.test(s(form, "taken")) ? s(form, "taken") : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const scope = await scopeOf(me);
  if (scope && !scope.has(studentId)) return { error: "맡은 반 학생의 답안만 넣을 수 있습니다." };
  const admin = createSupabaseAdmin();
  const { data: round } = await admin.from("exam_prep_rounds").select("exam_id").eq("prep_id", prepId).eq("exam_id", examId).maybeSingle();
  if (!round) return { error: "이 대비에 없는 시험입니다." };

  const { list, answers, traps } = await keyOf(examId);
  const { data: sheet, error } = await admin
    .from("exam_sheets")
    .upsert({ prep_id: prepId, exam_id: examId, student_id: studentId, taken_on: takenOn, entered_by: me.id, updated_at: new Date().toISOString() }, { onConflict: "prep_id,exam_id,student_id" })
    .select("id")
    .single();
  if (error || !sheet) return { error: "저장하지 못했습니다." };
  const rows = list.map((it) => {
    const submitted = s(form, `a_${it.id}`).slice(0, 200);
    const auto = markOf(it, answers.get(it.id) ?? "", submitted);
    const o = s(form, `o_${it.id}`);
    const flip = (o === "correct" || o === "wrong") && auto !== "blank" && o !== auto;
    const verdict: Verdict = flip ? (o as Verdict) : auto;
    return { sheet_id: sheet.id, item_id: it.id, submitted, verdict, overridden: flip, cause: verdict === "wrong" ? trapCause(it, answers.get(it.id) ?? "", submitted, traps.get(it.id) ?? []) : null };
  });
  if (rows.length) await admin.from("exam_marks").upsert(rows, { onConflict: "sheet_id,item_id" });
  revalidatePath(`${baseOf(me.role)}/p/${prepId}`);
  return { saved: Date.now() };
}

export async function deleteSheetAction(form: FormData) {
  const me = await requireRole(...STAFF);
  const prepId = s(form, "prep");
  const studentId = s(form, "student");
  const scope = await scopeOf(me);
  if (!scope || scope.has(studentId)) {
    await createSupabaseAdmin().from("exam_sheets").delete().eq("prep_id", prepId).eq("exam_id", s(form, "exam")).eq("student_id", studentId);
  }
  revalidatePath(`${baseOf(me.role)}/p/${prepId}`);
  redirect(`${baseOf(me.role)}/p/${prepId}`);
}
