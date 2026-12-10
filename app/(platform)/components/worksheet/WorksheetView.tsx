import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { FORMS, headOf, splitOf, wsNo } from "@/lib/platform/worksheet";
import { palette } from "@/lib/platform/palettes";
import { loadWorksheet } from "@/lib/platform/worksheetData";
import Sheet from "./Sheet";
import PrintButton from "./PrintButton";

// 만든 학습지 한 장: 화면 위쪽은 도구(인쇄에서 빠짐), 아래는 A4 종이. 정답 줄은 화면에서만.
export default async function WorksheetView({ id, base, sent }: { id: string; base: string; sent: boolean }) {
  const got = await loadWorksheet(id);
  if (!got) notFound();
  const { ws, items } = got;
  const admin = createSupabaseAdmin();
  const { data: rows } = await admin.from("worksheet_items").select("pos, item_id").eq("worksheet_id", id).order("pos");
  const ids = ((rows ?? []) as { pos: number; item_id: string }[]).map((r) => r.item_id);
  const { data: ans } = ids.length ? await admin.from("item_answers").select("item_id, answer").in("item_id", ids) : { data: [] };
  const answerOf = new Map(((ans ?? []) as { item_id: string; answer: string }[]).map((a) => [a.item_id, a.answer]));
  const { data: asg } = await admin.from("assignments").select("id, class_id, student_id, classes(name), profiles!assignments_student_id_fkey(name)").eq("worksheet_id", id);
  type A = { id: string; classes: { name: string } | null; profiles: { name: string } | null };
  const to = ((asg ?? []) as unknown as A[]).map((a) => a.classes?.name ?? a.profiles?.name ?? "").filter(Boolean);
  const title = `${FORMS[ws.form].label} · 학습지 ${wsNo(ws.no)}`;

  return (
    <div>
      <div className="ws-tools">
        <Link href={base} className="p-note">← 학습지 만들기</Link>
        <h1 className="p-h2">학습지 {wsNo(ws.no)}</h1>
        <span className="p-note">
          {FORMS[ws.form].label} · {items.length}문항 · {palette(ws.palette).name}
          {to.length ? ` · ${to.join(", ")}에게 냄` : " · 인쇄용"}
        </span>
        {sent && <span className="p-note" style={{ color: "var(--moss)" }}>휴대폰 「오늘」에 놓였습니다.</span>}
        <span style={{ marginLeft: "auto" }}><PrintButton /></span>
      </div>
      <div className="ws-sheetwrap">
        <Sheet form={ws.form} split={splitOf(ws.form, ws.split)} head={headOf(ws.form, ws.head)} paletteId={ws.palette} items={items} mast={{ ...ws, title, name: ws.for_label, total: items.length, spine: ws.spine ?? "" }} />
        <div className="p-no-print" style={{ width: "210mm", margin: "0 auto", padding: "0 0 40px" }}>
          <h2 className="p-kicker">정답 — 화면에서만 보입니다</h2>
          <p className="p-mono" style={{ fontSize: 13, lineHeight: 2 }}>
            {ids.map((iid, i) => (
              <span key={iid} style={{ marginRight: 18, whiteSpace: "nowrap" }}>
                <b>{String(i + 1).padStart(2, "0")}</b> {answerOf.get(iid) ?? "—"}
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
