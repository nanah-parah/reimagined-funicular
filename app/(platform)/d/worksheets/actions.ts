"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { buildPicks, readPlan, recipientOf, wrongSource } from "@/lib/platform/worksheetData";
import { FORMS, formNote, hasSpine, mastDefaults, wsNo } from "@/lib/platform/worksheet";
import { characterOf } from "@/lib/platform/mastCopy";
import { palette } from "@/lib/platform/palettes";
import { leaveStaffCheer } from "@/lib/platform/cheerServer";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// 학습지 한 장을 만든다. 반이나 학생에게 출제한다. 종이로만 뽑는 학습지는 없다(원장 12-13).
// 문항은 화면에서 본 미리보기와 같은 규칙(seed)으로 서버에서 다시 고른다.
export async function createWorksheetAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const back = s(form, "back") || "/d/worksheets";
  const fail = (m: string) => redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(m)}`);

  const params: Record<string, string | string[]> = {};
  for (const k of ["course", "origin", "src", "form", "source", "per", "order", "seed", "to", "book", "split", "head", "wrong", "way", "cap", "n0", "n1", "n2", "n3", "by", "keep", "tw", "qt", "fresh"]) params[k] = s(form, k);
  params.no = form.getAll("no").map(String);
  params.code = form.getAll("code").map(String);
  params.step = form.getAll("step").map(String);
  params.wc = form.getAll("wc").map(String);
  const plan = readPlan(params);
  const who = await recipientOf(plan.to);
  const mode = "assign" as const;
  if (!who) fail("출제 대상(반이나 학생)을 골라 주세요.");
  // 강사는 자기 반 학생에게만
  if (me.role === "teacher" && who) {
    const admin = createSupabaseAdmin();
    const classId = who.kind === "c" ? who.id : ((await admin.from("student_details").select("class_id").eq("student_id", who.id).maybeSingle()).data?.class_id as string | null);
    const { data: k } = classId ? await admin.from("classes").select("teacher_id, co_teacher_id").eq("id", classId).maybeSingle() : { data: null };
    if (!k || (k.teacher_id !== me.id && k.co_teacher_id !== me.id)) fail("담당하는 반의 학생에게만 낼 수 있습니다.");
  }

  const built = await buildPicks(plan, who);
  if (built.picks.length === 0 && built.bookTasks.length === 0) fail(built.note || "고른 유형에 낼 문항이 없습니다.");

  const admin = createSupabaseAdmin();
  // 바로 만들기(학생 › 교재의 오답학습지 창, 원장 12-16): 머리 문안을 학습지 만들기 화면과 같은 규칙으로 서버에서 채운다.
  const auto = s(form, "auto") === "1";
  if (auto && built.picks.length) {
    const codes = [...new Set(built.picks.map((p) => p.code).filter(Boolean))];
    const d = mastDefaults(plan.form, built.picks.length, plan.head, { codes, character: characterOf({ wrong: !!plan.wrong, origin: plan.origin, order: plan.order, codes }) });
    const src = plan.wrong && who?.kind === "s" ? await wrongSource(plan.wrong, who.id) : null;
    const fill: Record<string, string> = {
      word_a: d.word_a, word_b: d.word_b, lead: d.lead, stanza: d.stanza,
      spine: hasSpine(plan.form, plan.head) ? d.spine : "",
      category: src ? `오답 · ${src.label}` : "",
      note: formNote(plan.form, built.picks.length),
    };
    for (const [k, v] of Object.entries(fill)) if (!form.get(k)) form.set(k, v);
  }
  let worksheetId: string | null = null;
  let no = 0;
  if (built.picks.length) {
    const sheetDate = /^\d{4}-\d{2}-\d{2}$/.test(s(form, "sheet_date")) ? s(form, "sheet_date") : null;
    const row = {
      created_by: me.id,
      form: plan.form,
      palette: palette(s(form, "palette")).id,
      word_a: s(form, "word_a"),
      word_b: s(form, "word_b"),
      lead: s(form, "lead"),
      stanza: s(form, "stanza"),
      category: s(form, "category"),
      note: s(form, "note"),
      for_label: who?.kind === "s" ? who.name : "",
      // 나눔은 언제나 적는다(템플릿마다 기본이 달라 비워 두면 예전 모양으로 열린다)
      split: plan.split,
      ...(plan.head === "exam" || plan.head === "color" ? { head: plan.head, spine: s(form, "spine") } : plan.form === "rebuild" ? { spine: s(form, "spine") } : {}),
    };
    const insert = (r: Record<string, unknown>) => admin.from("worksheets").insert(r).select("id, no").single();
    // 날짜 칸(sheet_date)은 SQL 을 실행하기 전이면 없다 — 그때는 날짜 없이 만든다
    let { data: ws, error } = await insert(sheetDate ? { ...row, sheet_date: sheetDate } : row);
    if (error && sheetDate && /sheet_date/.test(error.message)) ({ data: ws, error } = await insert(row));
    if (error && /split/.test(error.message)) fail("이 나눔은 Supabase에서 10번 SQL(나눔 넓히기)을 실행한 뒤에 만들 수 있습니다.");
    if (error || !ws) fail(`학습지를 만들지 못했습니다. ${error?.message ?? ""}`);
    worksheetId = ws!.id as string;
    no = Number(ws!.no);
    const { error: e2 } = await admin
      .from("worksheet_items")
      .insert(built.picks.map((p, i) => ({ worksheet_id: worksheetId, pos: i + 1, item_id: p.item_id, label: p.label })));
    if (e2) {
      await admin.from("worksheets").delete().eq("id", worksheetId);
      fail(`문항을 넣지 못했습니다. ${e2.message}`);
    }
  }

  if (mode === "assign" && who) {
    const due = s(form, "due") || null;
    const base = { created_by: me.id, class_id: who.kind === "c" ? who.id : null, student_id: who.kind === "s" ? who.id : null, due_on: due };
    const rows: Record<string, unknown>[] = [];
    if (worksheetId) rows.push({ ...base, worksheet_id: worksheetId, title: `${plan.wrong ? "오답학습지" : FORMS[plan.form].label} · 학습지 ${wsNo(no)}` });
    for (const t of built.bookTasks) rows.push({ ...base, textbook_id: plan.book, seq_from: t.from, seq_to: t.to, title: `${t.code} · 책 번호 ${t.from}~${t.to}` });
    const { error } = await admin.from("assignments").insert(rows);
    if (error) fail(`과제를 내지 못했습니다. ${error.message}`);
  }

  const role = me.role === "director" ? "원장" : me.role === "vice" ? "부원장" : "강사";
  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${role} · ${plan.wrong ? "오답" : ""}학습지 ${worksheetId ? wsNo(no) : ""} ${built.picks.length}문항${built.bookTasks.length ? ` · 책 번호 과제 ${built.bookTasks.length}건` : ""}${mode === "assign" && who ? ` → ${who.name}` : " (인쇄용)"}`,
  });
  revalidatePath("/d/worksheets");
  if (mode === "assign") await leaveStaffCheer("issue"); // 학생에게 낸 순간
  // 학생 화면에서 바로 만들었으면 그 학생의 학습지 탭으로 돌아간다(매쓰플랫처럼 목록 맨 위에 새 학습지)
  const stay = s(form, "stay");
  if (worksheetId && /^\/(d|t)\/students\?s=[0-9a-f-]{36}$/.test(stay)) {
    revalidatePath("/d/students");
    revalidatePath("/t/students");
    redirect(`${stay}&tab=sheets&ok=wrongsheet&n=${built.picks.length}`);
  }
  if (worksheetId) redirect(`${me.role === "teacher" ? "/t" : "/d"}/worksheets/${worksheetId}${mode === "assign" ? "?sent=1" : ""}`);
  redirect(`${back}${back.includes("?") ? "&" : "?"}sent=book`);
}
