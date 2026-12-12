import { NextResponse } from "next/server";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

// 원본 시험지 — 선생님만, 10분 동안 열리는 주소로 넘긴다.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole("director", "vice");
  const { id } = await params;
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("school_exams").select("pdf_path").eq("id", id).maybeSingle();
  if (!data?.pdf_path) return new NextResponse("원본 없음", { status: 404 });
  const { data: url } = await admin.storage.from("school-exams").createSignedUrl(data.pdf_path, 600);
  if (!url?.signedUrl) return new NextResponse("열지 못했습니다", { status: 500 });
  return NextResponse.redirect(url.signedUrl);
}
