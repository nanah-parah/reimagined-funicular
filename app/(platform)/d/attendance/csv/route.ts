import { requireMenu } from "@/lib/platform/session";
import { attendanceCsv } from "@/lib/platform/attendanceData";

// 한 달 출결 표 내려받기(CSV, 엑셀에서 바로 열림)
export async function GET(request: Request) {
  const me = await requireMenu("attendance", "director", "vice");
  const month = new URL(request.url).searchParams.get("month") ?? "";
  const { name, body } = await attendanceCsv(me, month);
  return new Response(body, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` },
  });
}
