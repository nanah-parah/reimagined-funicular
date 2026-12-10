import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import Link from "next/link";
import { headers } from "next/headers";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { ledgerFor, reportOf, reportsOf } from "@/lib/platform/reportData";
import { observations, READER_LABEL, type Reader } from "@/lib/platform/ledger";
import ReportPhone from "../../components/ReportPhone";
import { saveReportAction, sendReportAction, withdrawReportAction } from "./actions";

export const metadata: Metadata = { title: "학습 보고서 · parah maths" };
export const dynamic = "force-dynamic";

const thisMonth = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()).slice(0, 7);
const shift = (p: string, d: number) => {
  const [y, m] = p.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
};

type SP = { m?: string; s?: string; error?: string; saved?: string; sent?: string };

// 월간 학습 보고서 — 숫자는 앱이 세고, 글은 원장이 쓴다. 원장이 확인한 뒤에만 학부모 링크가 열린다.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("director", "vice");
  const sp = await searchParams;
  const period = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : thisMonth();
  const admin = createSupabaseAdmin();
  const [{ data: studentsRaw }, reports] = await Promise.all([
    admin.from("profiles").select("id, name, login_id").eq("role", "student").eq("status", "active").order("login_id"),
    reportsOf(period),
  ]);
  const students = (studentsRaw ?? []) as { id: string; name: string; login_id: string }[];
  const byStudent = new Map(reports.map((r) => [r.student_id, r]));
  const cur = students.find((x) => x.id === sp.s) ?? null;
  const report = cur ? await reportOf(cur.id, period) : null;
  const ledger = cur ? (report?.status === "sent" ? report.ledger : await ledgerFor(cur.id, period)) : null;
  const reader: Reader = report?.reader ?? "parent";
  const body = report?.body ?? (cur && ledger ? observations(ledger, cur.name, reader).join("\n\n") : "");
  const sent = report?.status === "sent";
  const { data: guardians } = cur ? await admin.from("guardians").select("name, relation, phone").eq("student_id", cur.id) : { data: [] };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const link = sent && report?.token ? `${origin}/r/${report.token}` : "";
  const counts = { sent: reports.filter((r) => r.status === "sent").length, draft: reports.filter((r) => r.status === "draft").length };

  return (
    <div className="p-desk">
      <Mast
        word="report"
        title="월간 학습 보고서"
        note={`${period.replace("-", ".")} · 원장님이 읽고 고친 뒤에만 나갑니다`}
        aside={<><Num n={counts.sent} label="보냄" /><Num n={counts.draft} label="초안" /><Num n={students.length - counts.sent - counts.draft} label="아직" /></>}
      />
      <nav className="p-side" aria-label="학생">
        <div className="p-stack p-side-head" style={{ gap: 4, paddingBottom: 12 }}>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <Link href={`/d/reports?m=${shift(period, -1)}${cur ? `&s=${cur.id}` : ""}`} className="p-note">←</Link>
            <b className="p-mono">{period.replace("-", ".")}</b>
            <Link href={`/d/reports?m=${shift(period, 1)}${cur ? `&s=${cur.id}` : ""}`} className="p-note">→</Link>
          </span>
          <span className="p-note">보냄 {counts.sent} · 초안 {counts.draft} · 아직 {students.length - counts.sent - counts.draft}</span>
        </div>
        {students.map((x) => {
          const r = byStudent.get(x.id);
          return (
            <Link key={x.id} href={`/d/reports?m=${period}&s=${x.id}`} aria-current={x.id === cur?.id ? "true" : undefined}>
              <span>{x.name}</span>
              <span className="p-label" style={{ color: r?.status === "sent" ? "var(--moss)" : r ? "var(--wood)" : undefined }}>{r?.status === "sent" ? "보냄" : r ? "초안" : "아직"}</span>
            </Link>
          );
        })}
      </nav>

      <main className="p-main" style={{ gap: 20 }}>
        {sp.error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{sp.error}</p>}
        {!cur || !ledger ? (
          <div className="p-empty">
            <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>왼쪽에서 학생을 고르세요</span>
            <span className="p-note">숫자는 그 달에 앱에 놓은 답으로 셉니다. 글은 숫자에서 바로 나오는 관찰만 초안으로 놓고, 해석과 다음에 할 일은 원장님이 씁니다.</span>
          </div>
        ) : (
          <>
            <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
              <h2 className="p-title">{cur.name} · {Number(period.slice(5))}월</h2>
              <span className="p-note">{sent ? `${report!.sent_at!.slice(5, 10).replace("-", ".")} 보냄 · ${report!.sent_via}` : report ? "초안" : "아직 저장 전"}</span>
            </div>
            <dl className="p-stats">
              <div><dt>답을 놓은 문항</dt><dd>{ledger.items}{ledger.prev && <span> 지난달 {ledger.prev.items}</span>}</dd></div>
              <div><dt>답을 놓은 날</dt><dd>{ledger.days}<span>일</span></dd></div>
              <div><dt>처음 시도에 맞힘</dt><dd>{ledger.firstTry}<span>%</span>{ledger.prev && <span> 지난달 {ledger.prev.firstTry}%</span>}</dd></div>
              <div><dt>두 번 놓침 · 다시 세움</dt><dd>{ledger.missed}<span> · {ledger.rebuilt}</span></dd></div>
            </dl>
            {ledger.pending > 0 && <p className="p-note">선생님 확인을 기다리는 답 {ledger.pending}개는 정답률에 넣지 않았습니다. 채점함에서 채점을 마친 뒤 저장하면 숫자가 다시 셉니다.</p>}

            <form action={saveReportAction} className="p-stack" style={{ gap: 12 }}>
              <input type="hidden" name="student" value={cur.id} />
              <input type="hidden" name="period" value={period} />
              <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
                <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>누가 읽나요</legend>
                <div className="p-seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                  {(Object.keys(READER_LABEL) as Reader[]).map((k) => (
                    <label key={k}><input type="radio" name="reader" value={k} defaultChecked={reader === k} disabled={sent} />{READER_LABEL[k]}</label>
                  ))}
                </div>
              </fieldset>
              <label className="p-field">
                보고서 글 — 문단은 빈 줄로 나눕니다
                <textarea name="body" defaultValue={body} rows={14} className="p-area" disabled={sent} />
              </label>
              <p className="p-note">관찰 다음에 원장님의 해석과 다음 달에 할 일을 이어 써 주세요. 해석은 확인할 방법과 함께, 통찰의 문장은 한두 개면 충분합니다.</p>
              <label className="p-field">
                원장 메모 — 보고서에 실리지 않음
                <textarea name="memo" defaultValue={report?.memo ?? ""} rows={3} className="p-area" disabled={sent} />
              </label>
              {!sent && (
                <div className="ws-row">
                  <button className="p-btn" style={{ background: "var(--pine)", color: "var(--paper)" }} name="mode" value="save">저장</button>
                  <button className="p-btn p-btn-wood" style={{ height: 44 }} name="mode" value="redraft">숫자로 초안 다시 — 글을 덮어씀</button>
                  {sp.saved && <span className="p-note" style={{ color: "var(--moss)" }}>저장했습니다.</span>}
                </div>
              )}
            </form>
          </>
        )}
      </main>

      {cur && ledger && (
        <aside className="p-aside p-stack" style={{ gap: 16 }}>
          <span className="p-kicker">휴대폰에서 보이는 모습</span>
          <div className="rp-frame">
            <ReportPhone name={cur.name} ledger={ledger} body={body} reader={reader} />
          </div>

          {!sent ? (
            me.role === "director" ? (
              report ? (
                <form action={sendReportAction} className="p-form">
                  <input type="hidden" name="student" value={cur.id} />
                  <input type="hidden" name="period" value={period} />
                  <span className="p-h2">확인하고 보내기</span>
                  <label className="p-check"><input type="radio" name="via" value="text" defaultChecked />문자 링크로</label>
                  <label className="p-check"><input type="radio" name="via" value="kakao" />카톡 이미지 4장</label>
                  <label className="p-check"><input type="radio" name="via" value="both" />둘 다</label>
                  <p className="p-note">저장된 글 그대로 나갑니다. 누르면 학부모 링크가 열리고, 원장님 휴대폰에서 문자나 카톡으로 보냅니다.</p>
                  <button className="p-btn p-btn-ember">확인했습니다 · 링크 열기</button>
                </form>
              ) : (
                <p className="p-note">저장한 뒤에 보낼 수 있습니다.</p>
              )
            ) : (
              <p className="p-note">보내기는 원장님이 확인한 뒤에만 합니다.</p>
            )
          ) : (
            <div className="p-form">
              <span className="p-h2">보낸 보고서</span>
              {sp.sent && <p className="p-note" style={{ color: "var(--moss)" }}>링크가 열렸습니다.</p>}
              <a href={link} target="_blank" rel="noreferrer" className="p-mono" style={{ fontSize: 12, wordBreak: "break-all" }}>{link} ↗</a>
              {((guardians ?? []) as { name: string; relation: string; phone: string }[]).filter((g) => g.phone).map((g) => (
                <a key={g.phone} className="p-btn p-btn-wood" style={{ height: 40 }} href={`sms:${g.phone.replace(/\D/g, "")}?&body=${encodeURIComponent(`${cur.name} 학생 ${Number(period.slice(5))}월 학습 보고서입니다. ${link}`)}`}>
                  문자 쓰기 · {g.relation || g.name} {g.phone}
                </a>
              ))}
              <p className="p-note">휴대폰에서 누르면 링크가 담긴 문자 창이 열립니다. 보내기는 원장님이 직접 누릅니다.</p>
              <span className="p-kicker">카톡 이미지</span>
              <div className="ws-row">
                {[1, 2, 3, 4].map((n) => (
                  <a key={n} href={`${link}/card/${n}`} download={`${cur.name}_${period}_${n}.png`} className="p-btn p-btn-wood" style={{ height: 32 }}>{n} / 4</a>
                ))}
              </div>
              <form action={withdrawReportAction}>
                <input type="hidden" name="student" value={cur.id} />
                <input type="hidden" name="period" value={period} />
                <button className="p-link-btn">거두기 — 링크를 닫고 초안으로</button>
              </form>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
