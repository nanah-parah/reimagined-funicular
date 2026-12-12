import "server-only";
import type { NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { classesOf } from "@/lib/platform/board";
import { getMe } from "@/lib/platform/session";
import { wsNo } from "@/lib/platform/worksheet";
import { pagePdf } from "@/lib/platform/pdf";

export type PdfPart = "sheet" | "student" | "teacher";
const PART_LABEL: Record<PdfPart, string> = { sheet: "문제지", student: "학생용 해설", teacher: "선생님용 해설" };

// 강사는 자기가 만든 학습지이거나, 담당 반(또는 그 반 학생)에게 나간 학습지만
export async function teacherCanSee(teacherId: string, id: string): Promise<boolean | null> {
  const admin = createSupabaseAdmin();
  const [{ data: ws }, mine, { data: asg }] = await Promise.all([
    admin.from("worksheets").select("created_by").eq("id", id).maybeSingle(),
    classesOf(teacherId),
    admin.from("assignments").select("class_id, student_id").eq("worksheet_id", id),
  ]);
  if (!ws) return null;
  const myClasses = new Set(mine.map((k) => k.id));
  if (ws.created_by === teacherId || (asg ?? []).some((a) => a.class_id && myClasses.has(a.class_id as string))) return true;
  const sids = (asg ?? []).map((a) => a.student_id).filter(Boolean) as string[];
  if (!sids.length) return false;
  const { data: d } = await admin.from("student_details").select("class_id").in("student_id", sids);
  return (d ?? []).some((r) => r.class_id && myClasses.has(r.class_id as string));
}

// 파일 이름: 출제 대상 · 날짜 · 학습지 번호 · 문제지(또는 해설)
async function fileName(id: string, part: PdfPart): Promise<string> {
  const admin = createSupabaseAdmin();
  const [{ data: ws }, { data: asg }] = await Promise.all([
    admin.from("worksheets").select("no, sheet_date, created_at").eq("id", id).maybeSingle(),
    admin.from("assignments").select("classes(name), profiles!assignments_student_id_fkey(name)").eq("worksheet_id", id),
  ]);
  type A = { classes: { name: string } | null; profiles: { name: string } | null };
  const to = ((asg ?? []) as unknown as A[]).map((a) => a.classes?.name ?? a.profiles?.name ?? "").filter(Boolean);
  const day = String(ws?.sheet_date ?? ws?.created_at ?? "").slice(0, 10);
  const parts = [to.slice(0, 3).join("·"), day, ws ? `학습지 ${wsNo(ws.no as number)}` : "학습지", PART_LABEL[part]].filter(Boolean);
  return parts.join(" ").replace(/[\\/:*?"<>|\n\r]+/g, " ").trim() + ".pdf";
}

// 학습지 PDF. 화면 쪽(base/id)을 연 사람의 쿠키로 그대로 열어 인쇄 규칙으로 A4 PDF 를 만든다.
export async function worksheetPdf(req: NextRequest, id: string, base: "/d/worksheets" | "/t/worksheets"): Promise<Response> {
  const me = await getMe();
  if (!me || me.status !== "active" || me.mustChange) return new Response("로그인이 필요합니다.", { status: 401 });
  if (base === "/d/worksheets" ? !["director", "vice"].includes(me.role) : me.role !== "teacher") {
    return new Response("볼 수 없는 학습지입니다.", { status: 403 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("학습지를 찾지 못했습니다.", { status: 404 });
  if (base === "/t/worksheets") {
    const ok = await teacherCanSee(me.id, id);
    if (ok === null) return new Response("학습지를 찾지 못했습니다.", { status: 404 });
    if (!ok) return new Response("볼 수 없는 학습지입니다.", { status: 403 });
  }
  const p = req.nextUrl.searchParams.get("part");
  const part: PdfPart = p === "student" || p === "teacher" ? p : "sheet";
  const q = part === "sheet" ? "part=sheet" : `sol=${part}&part=sol`;
  const url = `${req.nextUrl.origin}${base}/${id}?${q}`;
  const cookies = req.cookies.getAll().map((c) => ({ name: c.name, value: c.value }));
  let pdf: Uint8Array | null;
  try {
    pdf = await pagePdf(url, cookies);
  } catch (e) {
    console.error("worksheet pdf", e);
    return new Response("PDF를 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.", { status: 500 });
  }
  if (!pdf) return new Response("로그인이 필요합니다.", { status: 401 });
  const name = await fileName(id, part);
  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="worksheet.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, no-store",
    },
  });
}
