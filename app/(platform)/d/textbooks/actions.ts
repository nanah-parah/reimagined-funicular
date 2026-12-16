"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { readSheetCsv } from "@/lib/platform/importCsv";
import { grade, type Verdict } from "@/lib/platform/grading";
import { ensureIssue } from "@/lib/platform/issues";
import { leaveStaffCheer } from "@/lib/platform/cheerServer";

export type ImportState = { ok: boolean; message: string; bookId?: string };

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function chunks<T>(rows: T[], size: number, fn: (part: T[]) => Promise<void>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export async function importAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const me = await requireRole("director");
  const file = form.get("file");
  const text = file instanceof File && file.size > 0 ? await file.text() : s(form, "paste");
  if (!text) return { ok: false, message: "CSV 파일을 고르거나 내용을 붙여 넣어 주세요." };

  const parsed = readSheetCsv(text);
  if (parsed.kind === "unknown") return { ok: false, message: `읽지 못했습니다. ${parsed.reason}` };
  const admin = createSupabaseAdmin();

  if (parsed.kind === "types") {
    const { error } = await admin
      .from("types")
      .upsert(parsed.rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "code" });
    if (error) return { ok: false, message: `유형을 넣지 못했습니다. ${error.message}` };
    await admin.from("audit_log").insert({ actor_id: me.id, text: `원장 · 유형 체계 ${parsed.rows.length}개를 넣었습니다` });
    revalidatePath("/d/textbooks");
    return { ok: true, message: `유형 ${parsed.rows.length}개를 넣었습니다.${parsed.skipped ? ` 표지·빈 줄 ${parsed.skipped}개는 건너뛰었습니다.` : ""}` };
  }

  // 교재: 고른 교재에 넣거나, 새 교재를 만든다.
  let bookId = s(form, "bookId");
  if (!bookId) {
    const title = s(form, "title");
    if (!title) return { ok: false, message: "새 교재라면 이름을 적어 주세요." };
    const layer = s(form, "layer");
    const { data, error } = await admin
      .from("textbooks")
      .upsert(
        {
          title,
          subject: s(form, "subject") || "공통수학1",
          part: "전권", // 한 권 = 이름 × 과목. 단원은 문항에 적는다(12-11).
          kind: layer ? "own" : "market",
          layer: layer || null,
        },
        { onConflict: "title,subject,part" }
      )
      .select("id")
      .single();
    if (error) return { ok: false, message: `교재를 만들지 못했습니다. ${error.message}` };
    bookId = data.id;
  }

  const answers = new Map(parsed.rows.map((r) => [r.seq, r.answer]));
  const unit = s(form, "part"); // 이 CSV가 담은 단원. 비우면 문항의 단원을 그대로 둔다.
  let failed = "";
  await chunks(parsed.rows, 400, async (part) => {
    if (failed) return;
    const { data, error } = await admin
      .from("items")
      .upsert(
        part.map(({ answer: _a, ...r }) => ({ ...r, textbook_id: bookId, ...(unit ? { part: unit } : {}) })),
        { onConflict: "textbook_id,seq" }
      )
      .select("id, seq");
    if (error) { failed = error.message; return; }
    const { error: aErr } = await admin
      .from("item_answers")
      .upsert(data.map((d) => ({ item_id: d.id, answer: answers.get(d.seq)! })), { onConflict: "item_id" });
    if (aErr) failed = aErr.message;
  });
  if (failed) return { ok: false, message: `일부만 들어갔을 수 있습니다. ${failed}`, bookId };

  await admin.from("audit_log").insert({ actor_id: me.id, text: `원장 · 교재 정답 ${parsed.rows.length}문항을 넣었습니다` });
  revalidatePath("/d/textbooks");
  return {
    ok: true,
    bookId,
    message: `${parsed.rows.length}문항의 번호·정답·유형을 넣었습니다.${parsed.skipped ? ` 빈 줄·겹친 번호 ${parsed.skipped}개는 건너뛰었습니다.` : ""}`,
  };
}

export type CheckState = { verdict?: Verdict; message: string };

// 원장이 채점기를 시험해 보는 칸. 기록은 남기지 않는다.
export async function checkAction(_prev: CheckState, form: FormData): Promise<CheckState> {
  await requireRole("director", "vice");
  const bookId = s(form, "bookId");
  const no = s(form, "no").replace(/[^0-9A-Za-z가-힣]/g, "");
  const submitted = s(form, "submitted");
  if (!bookId || !no) return { message: "번호를 적어 주세요." };
  const admin = createSupabaseAdmin();
  const { data: items } = await admin
    .from("items")
    .select("id, answer_kind, seq, book_no")
    .eq("textbook_id", bookId)
    .or(`seq.eq.${no.padStart(4, "0")},book_no.eq.${no}`)
    .limit(2);
  if (!items?.length) return { message: "그 번호의 문항이 없습니다." };
  if (items.length > 1) return { message: "번호가 두 문항에 걸립니다. 네 자리 번호로 적어 주세요." };
  const { data: ans } = await admin.from("item_answers").select("answer").eq("item_id", items[0].id).single();
  const verdict = grade(items[0].answer_kind, ans?.answer ?? "", submitted);
  return { verdict, message: `${items[0].seq} · ${items[0].answer_kind}` };
}

// 서가로 돌아갈 주소. view 는 서가가 보던 거르기(학교급·출처·과정·검색)를 그대로 싣는다.
const shelfBack = (form: FormData, note: string) => {
  const view = String(form.get("view") ?? "").replace(/^\?/, "");
  const safe = /^[\w%.=&+-]{0,300}$/.test(view) ? view.split("&").filter((kv) => kv && !/^(ok|err|n)=/.test(kv)).join("&") : "";
  return `/d/textbooks?${safe ? `${safe}&` : ""}${note}`;
};

// 출제하기 — 교재 화면에서 반을 펼쳐 학생을 고르고 이 책을 1회독으로 쥐여 준다(사람 먼저, 12-11).
// 이미 가진 학생은 건너뛴다. 숙제·재출제는 학생 › 교재 탭에서.
export async function issueManyAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const bookId = s(form, "bookId");
  const back = (q: string) => shelfBack(form, q);
  const students = [...new Set(form.getAll("student").map(String).filter(Boolean))].slice(0, 200);
  if (!bookId || !students.length) redirect(back("err=none"));
  const admin = createSupabaseAdmin();
  const { data: had } = await admin.from("book_issues").select("student_id").eq("textbook_id", bookId).in("student_id", students);
  const skip = new Set((had ?? []).map((h) => h.student_id as string));
  const fresh = students.filter((x) => !skip.has(x));
  if (!fresh.length) redirect(back("err=had"));
  const { data, error } = await admin
    .from("book_issues")
    .insert(fresh.map((sid) => ({ student_id: sid, textbook_id: bookId, round: 1, created_by: me.id })))
    .select("id");
  if (error || !data?.length) redirect(back("err=fail"));
  const { data: b } = await admin.from("textbooks").select("title").eq("id", bookId).maybeSingle();
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${me.role === "director" ? "원장" : "부원장"} · 「${b?.title ?? ""}」 ${data.length}명에게 출제` });
  revalidatePath("/d/textbooks");
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  await leaveStaffCheer("issue");
  redirect(back(`ok=issued&n=${data.length}`));
}

export type AssignState = { ok: boolean; message: string };

// 반 전체에 숙제 — 학생 › 반 전체 화면에서. 교재 번호 범위를 반 학생 한 명 한 명에게(아직 없으면 1회독 출제부터).
export async function assignAction(_prev: AssignState, form: FormData): Promise<AssignState> {
  const me = await requireRole("director", "vice");
  const bookId = s(form, "bookId");
  const to = s(form, "to");
  const target = s(form, "target");
  const pad = (v: string) => v.replace(/\D/g, "").padStart(4, "0");
  const from = pad(s(form, "from"));
  const until = to ? pad(to) : from;
  if (!bookId || !target || from === "0000") return { ok: false, message: "누구에게, 몇 번부터인지 적어 주세요." };
  if (until < from) return { ok: false, message: "끝 번호가 시작 번호보다 앞입니다." };
  const [kind, id] = target.split(":");
  const admin = createSupabaseAdmin();
  const { count } = await admin
    .from("items")
    .select("id", { count: "exact", head: true })
    .eq("textbook_id", bookId)
    .gte("seq", from)
    .lte("seq", until);
  if (!count) return { ok: false, message: "그 범위에 문항이 없습니다." };
  // 숙제는 늘 출제에 매단다. 아직 출제하지 않은 학생에게는 이 책을 1회독으로 먼저 출제한다.
  // 반을 고르면 그 반 학생 한 명 한 명에게 같은 숙제가 따로 놓인다(매쓰플랫의 '전체').
  let students: string[] = [];
  if (kind === "s") students = [id];
  else {
    const { data: ds } = await admin.from("student_details").select("student_id, profiles!inner(status)").eq("class_id", id);
    students = ((ds ?? []) as unknown as { student_id: string; profiles: { status: string } }[])
      .filter((d) => d.profiles.status !== "left")
      .map((d) => d.student_id);
  }
  if (!students.length) return { ok: false, message: "그 반에 학생이 없습니다." };
  const rows = [];
  for (const sid of students) {
    const iss = await ensureIssue(admin, sid, bookId, me.id);
    if (!iss) return { ok: false, message: "출제를 만들지 못했습니다. 합본 SQL을 실행했는지 확인해 주세요." };
    rows.push({
      created_by: me.id,
      textbook_id: bookId,
      issue_id: iss.id,
      round: iss.round,
      title: s(form, "title"),
      seq_from: from,
      seq_to: until,
      student_id: sid,
      due_on: s(form, "due") || null,
    });
  }
  const { error } = await admin.from("assignments").insert(rows);
  if (error) return { ok: false, message: `과제를 내지 못했습니다. ${error.message}` };
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${me.role === "director" ? "원장" : "부원장"} · ${from}~${until} ${count}문항을 과제로 냈습니다` });
  await leaveStaffCheer("issue");
  return { ok: true, message: `${from}~${until}, ${count}문항을 ${students.length > 1 ? `${students.length}명에게 ` : ""}숙제로 냈습니다.` };
}

// 서가의 출제 창에서 출제 취소(원장 12-17, 매쓰플랫처럼 − 를 누르고 한 번 더 확인).
// 학생 › 교재 탭의 출제 취소와 같다: 그 회차와 거기 매달린 숙제를 지우고, 학생이 낸 답은 남긴다.
export async function cancelFromShelfAction(form: FormData) {
  const me = await requireRole("director", "vice");
  const issueId = String(form.get("issue") ?? "").trim();
  const admin = createSupabaseAdmin();
  const { data: cur } = await admin
    .from("book_issues")
    .select("id, round, student_id, textbook:textbooks(title)")
    .eq("id", issueId)
    .maybeSingle();
  if (!cur) redirect(shelfBack(form, "err=gone"));
  const { error } = await admin.from("book_issues").delete().eq("id", issueId);
  if (error) redirect(shelfBack(form, "err=fail"));
  const { data: who } = await admin.from("profiles").select("name").eq("id", cur.student_id).maybeSingle();
  const name = (who?.name as string) ?? "";
  const title = (cur.textbook as unknown as { title: string } | null)?.title ?? "";
  await admin.from("audit_log").insert({
    actor_id: me.id,
    text: `${me.role === "director" ? "원장" : "부원장"} · ${name} 「${title}」${(cur.round as number) > 1 ? ` ${cur.round}회독` : ""} 출제를 취소했습니다`,
  });
  revalidatePath("/d/textbooks");
  revalidatePath("/d/students");
  revalidatePath("/t/students");
  redirect(shelfBack(form, "ok=canceled"));
}
