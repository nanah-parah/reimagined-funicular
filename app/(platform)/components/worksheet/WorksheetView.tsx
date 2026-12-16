import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { FORMS, headOf, splitOf, wsNo } from "@/lib/platform/worksheet";
import { palette } from "@/lib/platform/palettes";
import { loadWorksheet } from "@/lib/platform/worksheetData";
import Sheet from "./Sheet";
import { verseFor } from "@/lib/platform/verses";
import PrintButton from "./PrintButton";
import PdfButtons from "./PdfButtons";
import { solutionsFor } from "@/lib/platform/solutionData";
import { AUDIENCE_LABEL, solutionHtml, type Audience } from "@/lib/platform/solution";

// 만든 학습지 한 장: 화면 위쪽은 도구(인쇄에서 빠짐), 아래는 A4 종이. 정답 줄은 화면에서만.
// part: PDF 내려받기에서 문제지만(sheet) 또는 해설만(sol) 찍을 때
export default async function WorksheetView({ id, base, sent, sol, part }: { id: string; base: string; sent: boolean; sol?: Audience | null; part?: "sheet" | "sol" | null }) {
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
  // 해설지 — 학생용·선생님용 중 하나를 학습지 뒤에 붙여 함께 인쇄한다
  const [stuSol, tchSol] = await Promise.all([solutionsFor(ids, "student"), solutionsFor(ids, "teacher")]);
  const solOf = sol === "teacher" ? tchSol : sol === "student" ? stuSol : null;
  const here = `${base}/${id}`;
  // 선생님용 해설은 언제나 유형 순서, 유형 이름과 함께(parah-twin-ladder). 문제지가 섞였으면 문제지 번호를 적는다.
  // 학생용은 문제지 번호 차례 그대로(학생이 자기 번호로 찾는다).
  const codeOf = (i: number) => items[i]?.group ?? "";
  const solOrder = ids.map((_, i) => i);
  if (sol === "teacher")
    solOrder.sort((a, b) => (codeOf(a) && codeOf(b) ? codeOf(a).localeCompare(codeOf(b), "ko", { numeric: true }) : codeOf(a) ? -1 : codeOf(b) ? 1 : 0) || (items[a]?.step ?? -1) - (items[b]?.step ?? -1) || a - b);
  const mixed = solOrder.some((v, k) => v !== k);
  const solCodes = sol === "teacher" ? [...new Set(ids.map((_, i) => codeOf(i)).filter(Boolean))] : [];
  const { data: tn } = solCodes.length ? await admin.from("types").select("code, name").in("code", solCodes) : { data: [] };
  const typeName = new Map(((tn ?? []) as { code: string; name: string }[]).map((t) => [t.code, t.name]));

  return (
    <div>
      <div className="ws-tools">
        <Link href={base} className="p-note">← 학습지 만들기</Link>
        <h1 className="p-h2">학습지 {wsNo(ws.no)}</h1>
        <span className="p-note">
          {FORMS[ws.form].label} · {items.length}문항 · {palette(ws.palette).name}
          {to.length ? ` · ${to.join(", ")}에게 냄` : " · 출제 대상 없음"}
        </span>
        {sent && <span className="p-note" style={{ color: "var(--moss)" }}>학생 앱 「오늘」에 놓였습니다.</span>}
        <span className="ws-solpick" style={{ marginLeft: "auto" }}>
          <span className="p-label">해설지</span>
          <Link href={here} aria-current={!sol ? "true" : undefined}>없음</Link>
          <Link href={`${here}?sol=student`} aria-current={sol === "student" ? "true" : undefined}>학생용 <small>{stuSol.size}/{ids.length}</small></Link>
          <Link href={`${here}?sol=teacher`} aria-current={sol === "teacher" ? "true" : undefined}>선생님용 <small>{tchSol.size}/{ids.length}</small></Link>
        </span>
        <PdfButtons href={`${here}/pdf`} parts={["sheet", ...(stuSol.size ? (["student"] as const) : []), ...(tchSol.size ? (["teacher"] as const) : [])]} />
        <span><PrintButton label="인쇄" /></span>
      </div>
      <div className="ws-sheetwrap">
        {part === "sol" ? null : <Sheet form={ws.form} split={splitOf(ws.form, ws.split)} head={headOf(ws.form, ws.head)} paletteId={ws.palette} items={items} mast={{ ...ws, title, name: ws.for_label, total: items.length, spine: ws.spine ?? "", date: ws.sheet_date ?? null }} verse={verseFor(ws.id)} />}
        {part !== "sheet" && sol && solOf ? (
          <section className="ws-sol" data-aud={sol}>
            <header className="ws-sol-h">
              <b>solutions.</b>
              <span>학습지 {wsNo(ws.no)} · {AUDIENCE_LABEL[sol]} 해설</span>
              {sol === "teacher" ? <em>수업하는 사람만 봅니다</em> : null}
            </header>
            {solOrder.map((i, k) => {
              const iid = ids[i];
              const body = solOf.get(iid);
              const code = codeOf(i);
              const step = items[i]?.step;
              const newType = sol === "teacher" && code && (k === 0 || codeOf(solOrder[k - 1]) !== code);
              return (
                <article key={iid} className="ws-sol-item">
                  {newType ? <h3 className="ws-sol-type" title={code}>{typeName.get(code) ?? code}</h3> : null}
                  <div className="ws-sol-no">
                    <b>{String(k + 1).padStart(2, "0")}</b>
                    {sol === "teacher" && (mixed || step != null) ? (
                      <span>{[mixed ? `문제지 ${i + 1}번` : "", step != null ? `STEP ${step}` : ""].filter(Boolean).join(" · ")}</span>
                    ) : null}
                    <span>정답 {answerOf.get(iid) ?? "·"}</span>
                  </div>
                  {body ? <div className="ws-sol-body" dangerouslySetInnerHTML={{ __html: solutionHtml(body) }} /> : <p className="ws-sol-none">아직 쓴 해설이 없습니다.</p>}
                </article>
              );
            })}
          </section>
        ) : null}
        <div className="p-no-print" style={{ width: "210mm", margin: "0 auto", padding: "0 0 40px" }}>
          <h2 className="p-kicker">정답 · 화면에서만 보입니다</h2>
          <p className="p-mono" style={{ fontSize: 13, lineHeight: 2 }}>
            {ids.map((iid, i) => (
              <span key={iid} style={{ marginRight: 18, whiteSpace: "nowrap" }}>
                <b>{String(i + 1).padStart(2, "0")}</b> {answerOf.get(iid) ?? "·"}
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
