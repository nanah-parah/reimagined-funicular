import "server-only";
import { parseSteps } from "./essay";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { padFits } from "./range";
import { settlePending } from "./settle";
import type { Verdict } from "./grading";
import { itemState, type ItemState } from "./progress";
import { itemsOfAssignment } from "./assignmentItems";
import { volumeOf } from "@/lib/platform/books";

export type Assignment = {
  id: string;
  title: string;
  seq_from: string | null;
  seq_to: string | null;
  due_on: string | null;
  textbook_id: string | null;
  worksheet_id: string | null;
  round?: number | null; // 몇 회독째 숙제인지(학습지는 1)
  textbook: { id: string; title: string; subject: string; part: string } | null;
  worksheet: { id: string; no: number; category: string; form: string } | null;
};

export type SheetItem = {
  id: string;
  seq: string;
  book_no: string;
  answer_kind: string;
  state: ItemState;
  tries: number;
  last: string; // 마지막으로 놓은 답(학생 자신의 것)
  essay: boolean; // 풀이 사진 칸. 원장 결정(12-11)으로 쓰지 않는다 — 서술형도 최종 답으로
  steps: number[];
  note: string; // 선생님이 남긴 한 줄
  score: number | null;
  photo: boolean;
};

// 학생이 받은 과제. RLS가 자기 반·자기 과제만 돌려준다.
export async function myAssignments(): Promise<Assignment[]> {
  const supabase = await createSupabaseServer();
  const { data } = await supabase
    .from("assignments")
    .select(
      "id, title, seq_from, seq_to, due_on, textbook_id, worksheet_id, round, textbook:textbooks(id, title, subject, part), worksheet:worksheets(id, no, category, form)"
    )
    .order("due_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(30);
  return (data ?? []) as unknown as Assignment[];
}

export async function sheetItems(a: Assignment, studentId: string): Promise<SheetItem[]> {
  const supabase = await createSupabaseServer();
  return sheetFromList(await itemsOfAssignment(supabase, a), studentId, a.round ?? 1);
}

// 문항 목록 + 이 학생이 그 회독에 놓은 답 → 답안지 줄
export async function sheetFromList(
  list: { id: string; seq: string; book_no: string; answer_kind: string; step_points?: string | null }[],
  studentId: string,
  round: number
): Promise<SheetItem[]> {
  const supabase = await createSupabaseServer();
  if (list.length === 0) return [];
  const { data: attempts } = await supabase
    .from("attempts")
    .select("id, item_id, verdict, submitted, created_at, comment, score, photo_path")
    .eq("student_id", studentId)
    .eq("round", round)
    .in("item_id", list.map((i) => i.id))
    .order("created_at");
  // 예전에 채점 대기로 남은 답은 지금 채점기로 다시 판정
  const settled = await settlePending(((attempts ?? []) as { id: number; item_id: string; verdict: string; submitted: string; photo_path: string | null }[]).filter((t) => t.verdict === "pending"));
  for (const t of attempts ?? []) if (settled.has(t.id as number)) t.verdict = settled.get(t.id as number)!;
  const by = new Map<string, { v: Verdict[]; last: string; note: string; score: number | null; photo: boolean }>();
  for (const t of attempts ?? []) {
    const e = by.get(t.item_id) ?? { v: [], last: "", note: "", score: null, photo: false };
    e.v.push(t.verdict as Verdict);
    e.last = t.submitted;
    e.note = (t.comment as string) || e.note;
    e.score = (t.score as number | null) ?? e.score;
    e.photo = e.photo || Boolean(t.photo_path);
    by.set(t.item_id, e);
  }
  // 범위 키패드로 칠 수 없는 정답(점 여럿·두 토막·1+√5 같은 끝값)은 글자판으로 받는다. 정답은 여기서만 보고 내보내지 않는다.
  const ranges = list.filter((i) => i.answer_kind === "범위").map((i) => i.id);
  const freeRange = new Set<string>();
  if (ranges.length) {
    const { data: keys } = await createSupabaseAdmin().from("item_answers").select("item_id, answer").in("item_id", ranges);
    for (const k of keys ?? []) if (!padFits(k.answer as string)) freeRange.add(k.item_id as string);
  }
  return list.map((i) => {
    const e = by.get(i.id);
    const s = itemState(e?.v ?? []);
    return {
      id: i.id, seq: i.seq, book_no: i.book_no, answer_kind: freeRange.has(i.id) ? "범위 글" : i.answer_kind, state: s.state, tries: s.tries, last: e?.last ?? "",
      essay: false, steps: parseSteps(i.step_points ?? null), note: e?.note ?? "", score: e?.score ?? null, photo: e?.photo ?? false,
    };
  });
}

export const worksheetName = (no: number) => `학습지 ${String(no).padStart(2, "0")}`;

export function bookLabel(a: Assignment) {
  if (a.worksheet) return [worksheetName(a.worksheet.no), a.worksheet.category].filter(Boolean).join(" · ");
  if (!a.textbook) return "";
  return [a.textbook.title, volumeOf(a.textbook), (a.round ?? 1) > 1 ? `${a.round}회독` : ""].filter(Boolean).join(" · ");
}

export function assignmentTitle(a: Assignment) {
  return a.title || (a.worksheet ? worksheetName(a.worksheet.no) : `${a.seq_from}–${a.seq_to}번`);
}
