import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "./session";
import { classesOf } from "./board";

// 출제(학생 × 교재 × 회차). 숙제는 늘 출제 하나에 매달린다.

// 이 사람이 이 학생의 교재를 만질 수 있는가: 원장·부원장은 모두, 강사는 맡은 반(함께 보는 반 포함) 학생만.
export async function canTouch(admin: SupabaseClient, me: Me, studentId: string): Promise<boolean> {
  if (me.role === "director" || me.role === "vice") return true;
  if (me.role !== "teacher") return false;
  const mine = (await classesOf(me.id)).map((c) => c.id);
  if (!mine.length) return false;
  const { data } = await admin.from("student_details").select("class_id").eq("student_id", studentId).maybeSingle();
  return !!data?.class_id && mine.includes(data.class_id as string);
}

// 이 학생에게 이 책의 가장 뒤 회차 출제를 돌려준다. 아직 없으면 1회독으로 출제한다.
export async function ensureIssue(admin: SupabaseClient, studentId: string, textbookId: string, by: string): Promise<{ id: string; round: number } | null> {
  const { data } = await admin
    .from("book_issues")
    .select("id, round")
    .eq("student_id", studentId)
    .eq("textbook_id", textbookId)
    .order("round", { ascending: false })
    .limit(1);
  if (data?.length) return data[0] as { id: string; round: number };
  const { data: made } = await admin
    .from("book_issues")
    .upsert({ student_id: studentId, textbook_id: textbookId, round: 1, created_by: by }, { onConflict: "student_id,textbook_id,round" })
    .select("id, round")
    .single();
  return (made as { id: string; round: number } | null) ?? null;
}

export const pad4 = (v: string) => v.replace(/\D/g, "").padStart(4, "0");
export const roundLabel = (n: number) => (n > 1 ? `${n}회독` : "");
