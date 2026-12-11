import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Me } from "./session";
import { hubTree } from "./studentHub";
import { allRowsOr } from "./allRows";
import { kstDay } from "./ledger";
import { kstTime, lateOn, monthCount, monthDays, stateOf, toCsv, type Mark } from "./attendance";

// 한 달 출결 표 — 학생 한 줄, 날짜마다 한 칸("등원 16:32–19:05", "결석"). 끝에 등원·결석·늦음 셈.
export async function attendanceCsv(me: Me, month: string): Promise<{ name: string; body: string }> {
  const m = /^\d{4}-\d{2}$/.test(month) ? month : kstDay(new Date().toISOString()).slice(0, 7);
  const days = monthDays(m);
  const tree = (await hubTree(me)).filter((k) => k.students.length);
  const ids = tree.flatMap((k) => k.students.map((s) => s.id));
  type Row = Mark & { student_id: string; day: string };
  const rows = ids.length
    ? await allRowsOr<Row>(() =>
        createSupabaseAdmin().from("attendance").select("student_id, day, in_at, out_at, absent, memo").in("student_id", ids).gte("day", days[0]).lte("day", days[days.length - 1]).order("day").order("student_id")
      )
    : [];
  const markOf = new Map(rows.map((r) => [`${r.student_id}|${r.day}`, r]));
  const out: string[][] = [["반", "이름", ...days.map((d) => d.slice(5).replace("-", ".")), "등원", "결석", "늦음"]];
  for (const k of tree) {
    for (const s of k.students) {
      const ms = days.map((d) => markOf.get(`${s.id}|${d}`)).filter(Boolean) as Row[];
      const c = monthCount(ms, k.schedule);
      out.push([
        k.name,
        s.name,
        ...days.map((d) => {
          const x = markOf.get(`${s.id}|${d}`);
          const st = stateOf(x);
          if (!x || st === "none") return x?.memo ?? "";
          if (st === "absent") return ["결석", x.memo].filter(Boolean).join(" ");
          const late = lateOn(x.in_at, d, k.schedule);
          return [`${kstTime(x.in_at)}${x.out_at ? `–${kstTime(x.out_at)}` : ""}`, late ? `${late}분 늦음` : "", x.memo].filter(Boolean).join(" ");
        }),
        String(c.came),
        String(c.absent),
        String(c.late),
      ]);
    }
  }
  return { name: `파라_출결_${m}.csv`, body: toCsv(out) };
}
