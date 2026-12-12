import type { NextRequest } from "next/server";
import { worksheetPdf } from "@/lib/platform/worksheetPdf";

// 학습지 PDF 내려받기(?part=sheet | student | teacher)
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return worksheetPdf(req, id, "/d/worksheets");
}
