"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { canTouch, pad4 } from "@/lib/platform/issues";
import { ROLE_LABEL } from "@/lib/platform/accounts";
import { leaveStaffCheer } from "@/lib/platform/cheerServer";

// Students › 교재 탭의 동사 넷 — 출제 · 재출제 · 출제 취소 · 숙제(내기·지우기).
// 원장·부원장은 모든 학생, 강사는 맡은 반 학생만. 돌아갈 곳(back)은 같은 화면.

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
// 돌아갈 곳: 같은 학생의 교재 탭. book 을 주면 그 출제가 펼쳐진 채로.
const backOf = (f: FormData, note: string, book?: string | null) => {
  const base = s(f, "base") === "/t" ? "/t" : "/d";
  const b = book === undefined ? s(f, "book") : book;
  return `${base}/students?s=${encodeURIComponent(s(f, "s"))}&tab=books${b ? `&book=${encodeURIComponent(b)}` : ""}&${note}`;
};

async function gate(form: FormData, studentId: string) {
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  if (!studentId || !(await canTouch(admin, me, studentId))) redirect(backOf(form, "err=scope"));
  return { me, admin, who: ROLE_LABEL[me.role] };
}

// 출제 — 이 학생에게 고른 책들을(1회독). 이미 가진 책은 건너뛴다.
export async function issueBookAction(form: FormData) {
  const studentId = s(form, "student");
  const books = [...new Set(form.getAll("book").map(String).filter(Boolean))].slice(0, 30);
  const { me, admin, who } = await gate(form, studentId);
  if (!books.length) redirect(backOf(form, "err=none", null));
  const { data: had } = await admin.from("book_issues").select("textbook_id").eq("student_id", studentId).in("textbook_id", books);
  const skip = new Set((had ?? []).map((h) => h.textbook_id as string));
  const fresh = books.filter((b) => !skip.has(b));
  if (!fresh.length) redirect(backOf(form, "err=had", null));
  const { data, error } = await admin
    .from("book_issues")
    .insert(fresh.map((b) => ({ student_id: studentId, textbook_id: b, round: 1, created_by: me.id })))
    .select("id, textbook:textbooks(title)");
  if (error || !data?.length) redirect(backOf(form, "err=fail", null));
  const titles = data.map((d) => (d.textbook as unknown as { title: string } | null)?.title ?? "").join(", ");
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · 「${titles}」 출제` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  await leaveStaffCheer("issue");
  redirect(backOf(form, `ok=issued&n=${data.length}`, data.length === 1 ? (data[0].id as string) : null));
}

// 재출제 — 같은 책을 한 번 더(다음 회차).
export async function reissueAction(form: FormData) {
  const issueId = s(form, "issue");
  const admin0 = createSupabaseAdmin();
  const { data: cur } = await admin0.from("book_issues").select("student_id, textbook_id").eq("id", issueId).maybeSingle();
  const { me, admin, who } = await gate(form, (cur?.student_id as string) ?? "");
  const { data: top } = await admin
    .from("book_issues")
    .select("round")
    .eq("student_id", cur!.student_id)
    .eq("textbook_id", cur!.textbook_id)
    .order("round", { ascending: false })
    .limit(1);
  const next = ((top?.[0]?.round as number) ?? 1) + 1;
  if (next > 9) redirect(backOf(form, "err=round"));
  const { data, error } = await admin
    .from("book_issues")
    .insert({ student_id: cur!.student_id, textbook_id: cur!.textbook_id, round: next, created_by: me.id })
    .select("id")
    .single();
  if (error || !data) redirect(backOf(form, "err=fail"));
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · 교재를 ${next}회독으로 다시 출제했습니다` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  await leaveStaffCheer("issue");
  redirect(backOf(form, "ok=reissued", data.id));
}

// 출제 취소 — 그 회차와 거기 매달린 숙제를 지운다. 학생이 놓은 답은 남는다(유형분석·기록).
export async function cancelIssueAction(form: FormData) {
  const issueId = s(form, "issue");
  const admin0 = createSupabaseAdmin();
  const { data: cur } = await admin0.from("book_issues").select("student_id, round, textbook:textbooks(title)").eq("id", issueId).maybeSingle();
  const { me, admin, who } = await gate(form, (cur?.student_id as string) ?? "");
  await admin.from("book_issues").delete().eq("id", issueId);
  const title = (cur?.textbook as unknown as { title: string } | null)?.title ?? "";
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · ${title}${(cur?.round as number) > 1 ? ` ${cur?.round}회독` : ""} 출제를 취소했습니다` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  redirect(backOf(form, "ok=canceled", null));
}

// 숙제 내기 — 출제된 책에서 번호 범위를, 마감일과 함께.
export async function homeworkAction(form: FormData) {
  const issueId = s(form, "issue");
  const admin0 = createSupabaseAdmin();
  const { data: iss } = await admin0.from("book_issues").select("id, student_id, textbook_id, round").eq("id", issueId).maybeSingle();
  const { me, admin, who } = await gate(form, (iss?.student_id as string) ?? "");
  const from = pad4(s(form, "from"));
  const until = s(form, "to") ? pad4(s(form, "to")) : from;
  if (from === "0000") redirect(backOf(form, "err=range"));
  if (until < from) redirect(backOf(form, "err=order"));
  const { count } = await admin
    .from("items")
    .select("id", { count: "exact", head: true })
    .eq("textbook_id", iss!.textbook_id)
    .gte("seq", from)
    .lte("seq", until);
  if (!count) redirect(backOf(form, "err=empty"));
  const { error } = await admin.from("assignments").insert({
    created_by: me.id,
    textbook_id: iss!.textbook_id,
    issue_id: iss!.id,
    round: iss!.round,
    student_id: iss!.student_id,
    title: s(form, "title"),
    seq_from: from,
    seq_to: until,
    due_on: s(form, "due") || null,
  });
  if (error) redirect(backOf(form, "err=fail"));
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · ${from}~${until} ${count}문항을 숙제로 냈습니다` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  redirect(backOf(form, `ok=homework&n=${count}`));
}

// 숙제 지우기 — 숙제 한 건만. 놓은 답은 남는다.
export async function deleteHomeworkAction(form: FormData) {
  const id = s(form, "assignment");
  const admin0 = createSupabaseAdmin();
  const { data: a } = await admin0.from("assignments").select("student_id, issue_id").eq("id", id).maybeSingle();
  if (!a?.issue_id) redirect(backOf(form, "err=fail"));
  const { me, admin, who } = await gate(form, (a?.student_id as string) ?? "");
  await admin.from("assignments").delete().eq("id", id);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · 숙제 한 건을 지웠습니다` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  redirect(backOf(form, "ok=hwdeleted"));
}

// 실수 지도 › 선생님 관찰 — 수업에서 본 것을 시스템 가설 위에 얹는다(원장 12-12: 사람 층이 가장 위).
const READS = ["agree", "rush", "concept", "misread", "other"] as const;
export async function mistakeNoteAction(form: FormData) {
  const studentId = s(form, "student");
  const base = s(form, "base") === "/t" ? "/t" : "/d";
  const back = (note: string) => `${base}/students?s=${encodeURIComponent(studentId)}&tab=mistakes${s(form, "term") ? `&term=${encodeURIComponent(s(form, "term"))}` : ""}&${note}`;
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  if (!studentId || !(await canTouch(admin, me, studentId))) redirect(back("err=scope"));
  const read = s(form, "read") as (typeof READS)[number];
  if (!READS.includes(read)) redirect(back("err=read"));
  const layer = Math.min(4, Math.max(1, Number(s(form, "layer")) || 1));
  const step = s(form, "step") === "" ? null : Math.min(3, Math.max(0, Number(s(form, "step"))));
  const { error } = await admin.from("mistake_notes").insert({
    student_id: studentId,
    layer,
    step,
    code: s(form, "code").slice(0, 20),
    cause: s(form, "cause").slice(0, 40),
    read,
    memo: s(form, "memo").replace(/[—–]/g, "·").slice(0, 300),
    created_by: me.id,
  });
  if (error) redirect(back("err=note"));
  revalidatePath(`${base}/students`);
  redirect(back("ok=note"));
}

export async function deleteMistakeNoteAction(form: FormData) {
  const studentId = s(form, "student");
  const base = s(form, "base") === "/t" ? "/t" : "/d";
  const me = await requireRole("director", "vice", "teacher");
  const admin = createSupabaseAdmin();
  if (!studentId || !(await canTouch(admin, me, studentId))) redirect(`${base}/students?s=${studentId}&tab=mistakes&err=scope`);
  // 강사는 자기가 남긴 관찰만 지운다
  let q = admin.from("mistake_notes").delete().eq("id", Number(s(form, "id"))).eq("student_id", studentId);
  if (me.role === "teacher") q = q.eq("created_by", me.id);
  await q;
  revalidatePath(`${base}/students`);
  redirect(`${base}/students?s=${encodeURIComponent(studentId)}&tab=mistakes${s(form, "term") ? `&term=${encodeURIComponent(s(form, "term"))}` : ""}`);
}

// 쪽으로 숙제 내기(매쓰플랫 「페이지 n개 선택 › 숙제 내기」, 원장 12-16). 고른 쪽들을 책 순서로 이어지는 덩어리마다 숙제 한 건씩.
// run = "0101-0108" (그 덩어리의 첫·끝 번호). 화면에서 쪽 → 번호 덩어리로 바꿔 보낸다.
export async function pageHomeworkAction(form: FormData) {
  const issueId = s(form, "issue");
  const admin0 = createSupabaseAdmin();
  const { data: iss } = await admin0.from("book_issues").select("id, student_id, textbook_id, round").eq("id", issueId).maybeSingle();
  const { me, admin, who } = await gate(form, (iss?.student_id as string) ?? "");
  const runs = form
    .getAll("run")
    .map(String)
    .map((r) => r.split("-"))
    .filter((r) => r.length === 2 && /^[0-9A-Za-z_]{1,16}$/.test(r[0]) && /^[0-9A-Za-z_]{1,16}$/.test(r[1]) && r[0] <= r[1])
    .slice(0, 60);
  if (!iss || !runs.length) redirect(backOf(form, "err=range"));
  const title = s(form, "title");
  const due = s(form, "due") || null;
  let total = 0;
  const rows: Record<string, unknown>[] = [];
  for (const [from, until] of runs) {
    const { count } = await admin.from("items").select("id", { count: "exact", head: true }).eq("textbook_id", iss!.textbook_id).is("twin_step", null).gte("seq", from).lte("seq", until);
    if (!count) continue;
    total += count;
    rows.push({ created_by: me.id, textbook_id: iss!.textbook_id, issue_id: iss!.id, round: iss!.round, student_id: iss!.student_id, title, seq_from: from, seq_to: until, due_on: due });
  }
  if (!rows.length) redirect(backOf(form, "err=empty"));
  const { error } = await admin.from("assignments").insert(rows);
  if (error) redirect(backOf(form, "err=fail"));
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${who} · ${title || "쪽"} ${total}문항을 숙제로 냈습니다` });
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  redirect(backOf(form, `ok=homework&n=${total}`));
}
