import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Mast from "../../../../components/Mast";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { sameName } from "@/lib/platform/accounts";
import { sheetOf } from "@/lib/diagnosis/sheet";
import { levelAverage } from "@/lib/scoringV2";
import ManageSide from "../../ManageSide";
import Report, { dayText, type DiagnosisRow, type LevelAverage } from "../Report";
import { PrintButton } from "../Tools";
import { deleteDiagnosisAction, linkStudentAction, saveDiagnosisMemoAction } from "../actions";

export const metadata: Metadata = { title: "학습성향 진단 · parah maths" };
export const dynamic = "force-dynamic";

const OK: Record<string, string> = { link: "원생에게 이었습니다.", unlink: "잇기를 풀었습니다.", memo: "메모를 저장했습니다." };
const ERR: Record<string, string> = {
  sql: "원생 잇기 칸이 아직 없습니다. 2026-12_platform_diagnosis.sql 을 먼저 실행해 주세요.",
  who: "그 원생을 찾지 못했습니다.",
  name: "이름이 맞지 않아 지우지 않았습니다. 이름을 그대로 다시 쳐 주세요.",
  fail: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요.",
};

type Row = DiagnosisRow & { student_id?: string | null; linked_at?: string | null; form_sheet?: unknown };

export default async function DiagnosisDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  await requireRole("director");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createSupabaseAdmin();

  const { data } = await admin.from("submissions").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const row = data as Row;
  const sheet = sheetOf(row);
  const hasLink = "student_id" in row;

  // 같은 판·같은 학교급 평균(10명 이상일 때만)
  let avg: LevelAverage = null;
  if (row.version && row.version !== "v1" && row.school_level) {
    const { data: peers } = await admin.from("submissions").select("dimension_scores").eq("version", row.version).eq("school_level", row.school_level);
    if (peers) avg = levelAverage(peers);
  }

  // 원생 목록(잇기) — 이름이 같은 원생을 맨 위에
  const [{ data: people }, { data: dets }] = await Promise.all([
    admin.from("profiles").select("id, name, login_id, status").eq("role", "student").order("name"),
    admin.from("student_details").select("student_id, school, grade, consent_diagnosis"),
  ]);
  const detOf = new Map(((dets ?? []) as { student_id: string; school: string; grade: string; consent_diagnosis: boolean }[]).map((d) => [d.student_id, d]));
  const kids = ((people ?? []) as { id: string; name: string; login_id: string; status: string }[])
    .filter((k) => k.status !== "left" || k.id === row.student_id)
    .sort((a, b) => Number(sameName(row.student_name, b.name)) - Number(sameName(row.student_name, a.name)) || a.name.localeCompare(b.name, "ko"));
  const linked = row.student_id ? kids.find((k) => k.id === row.student_id) : undefined;
  const linkedDet = linked ? detOf.get(linked.id) : undefined;
  // 같은 원생의 다른 응답(다시 받은 진단)
  const others = row.student_id
    ? (((await admin.from("submissions").select("id, created_at").eq("student_id", row.student_id).neq("id", row.id).order("created_at", { ascending: false })).data ?? []) as { id: string; created_at: string }[])
    : [];

  return (
    <div className="p-desk">
      <Mast word="profile" title={`${row.student_name} · 학습성향 진단`} note={`${dayText(row.created_at)} 응답 · ${sheet.version}`} />
      <ManageSide current="diagnosis" />

      <main className="p-main" style={{ gap: 16 }}>
        <div className="dg-no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <Link href="/d/manage/diagnosis" className="p-btn p-btn-quiet">목록으로</Link>
          <PrintButton />
        </div>
        {sp.ok && OK[sp.ok] && <p className="p-alert dg-no-print" role="status">{OK[sp.ok]}</p>}
        {sp.err && ERR[sp.err] && <p className="p-alert dg-no-print" role="alert">{ERR[sp.err]}</p>}
        <Report row={row} sheet={sheet} avg={avg} />
      </main>

      <aside className="p-aside p-stack" style={{ gap: 20 }}>
        <div className="p-form" id="link" style={{ gap: 12 }}>
          <div className="p-kicker">원생</div>
          {!hasLink ? (
            <p className="p-note">{ERR.sql}</p>
          ) : linked ? (
            <>
              <p style={{ fontSize: 15 }}>
                <b>{linked.name}</b> <span className="p-mono p-muted" style={{ fontSize: 12 }}>{linked.login_id}</span>
              </p>
              <p className="p-note">
                {[linkedDet?.school, linkedDet?.grade].filter(Boolean).join(" · ")}
                {linkedDet && !linkedDet.consent_diagnosis ? " · 원생 정보의 진단 동의 칸은 아직 비어 있습니다." : ""}
              </p>
              {others.length > 0 && (
                <p className="p-note">
                  다른 응답{" "}
                  {others.map((o, i) => (
                    <span key={o.id}>{i ? " · " : ""}<Link href={`/d/manage/diagnosis/${o.id}`} className="p-name-link">{dayText(o.created_at)}</Link></span>
                  ))}
                </p>
              )}
              <form action={linkStudentAction}>
                <input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="student" value="" />
                <button className="p-btn p-btn-quiet">잇기 풀기</button>
              </form>
            </>
          ) : (
            <form action={linkStudentAction} className="p-stack" style={{ gap: 10 }}>
              <input type="hidden" name="id" value={row.id} />
              <label className="p-field">
                이 응답을 이을 원생
                <select name="student" required defaultValue={kids.find((k) => sameName(row.student_name, k.name))?.id ?? ""}>
                  <option value="" disabled>고르기</option>
                  {kids.map((k) => {
                    const d = detOf.get(k.id);
                    return (
                      <option key={k.id} value={k.id}>
                        {k.name} · {[d?.school, d?.grade].filter(Boolean).join(" ") || k.login_id}
                      </option>
                    );
                  })}
                </select>
              </label>
              <button className="p-btn p-btn-wood" style={{ alignSelf: "flex-start" }}>잇기</button>
              <p className="p-note">상담 뒤 등록한 학생이면 먼저 「원생」에서 등록한 다음 잇습니다.</p>
            </form>
          )}
        </div>

        <form action={saveDiagnosisMemoAction} className="p-form" style={{ gap: 12 }}>
          <input type="hidden" name="id" value={row.id} />
          <div className="p-kicker">상담 뒤</div>
          <label className="p-field">
            권장 수업 방향
            <textarea name="recommendation" rows={4} defaultValue={row.recommendation ?? ""} style={{ height: "auto", padding: 10, resize: "vertical" }} />
          </label>
          <label className="p-field">
            원장 메모
            <textarea name="admin_memo" rows={6} defaultValue={row.admin_memo ?? ""} style={{ height: "auto", padding: 10, resize: "vertical" }} />
          </label>
          <p className="p-note">인쇄하면 결과지 끝에 함께 나옵니다.</p>
          <button className="p-btn p-btn-ember">저장</button>
        </form>

        <details className="p-pwreset p-erase">
          <summary>이 학생 응답 지우기</summary>
          <form action={deleteDiagnosisAction}>
            <p>{row.student_name}의 이 응답과 메모를 지웁니다. 되돌릴 수 없습니다. 확인을 위해 이름을 그대로 쳐 주세요.</p>
            <input type="hidden" name="id" value={row.id} />
            <div>
              <input name="confirm" placeholder={row.student_name} aria-label="지울 응답의 이름" autoComplete="off" required />
              <button className="p-btn p-btn-ember">지우기</button>
            </div>
          </form>
        </details>
      </aside>
    </div>
  );
}
