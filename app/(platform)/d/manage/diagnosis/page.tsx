import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Mast, { Num } from "../../../components/Mast";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { sameName } from "@/lib/platform/accounts";
import ManageSide from "../ManageSide";
import { deleteDiagnosisAction, linkStudentAction } from "./actions";
import { CopyFormLink } from "./Tools";
import { dayText } from "./Report";
import "./diagnosis.css";

export const metadata: Metadata = { title: "학습성향 진단 · parah maths" };
export const dynamic = "force-dynamic";

// 관리 › 진단(원장 12-16) — 공개 진단 화면(/)에 들어온 응답을 원장 화면에서 보고, 원생에게 잇는다.
// 원장만 본다. 옛 관리자(/admin)는 그대로 두되, 앞으로는 여기서 관리한다.

type Sub = {
  id: string;
  created_at: string;
  version: string | null;
  student_name: string;
  school: string;
  grade: string;
  reliability: { level: string };
  top_strengths: string[];
  top_gaps: string[];
  student_id?: string | null;
};
type Kid = { id: string; name: string; login_id: string; status: string; school: string; grade: string };

const REL: Record<string, string> = { good: "양호", minor: "경미", warn: "주의", none: "미점검" };
const norm = (v: string) => v.replace(/\s+/g, "").replace(/(학교|등학교)$/, "");

export default async function DiagnosisList({ searchParams }: { searchParams: Promise<{ v?: string; deleted?: string; err?: string }> }) {
  await requireRole("director");
  const sp = await searchParams;
  const view = sp.v === "open" || sp.v === "linked" ? sp.v : "all";
  const admin = createSupabaseAdmin();

  const cols = "id, created_at, version, student_name, school, grade, reliability, top_strengths, top_gaps";
  const res = await admin.from("submissions").select(`${cols}, student_id`).order("created_at", { ascending: false });
  const noSql = !!res.error;
  const subs = ((noSql ? (await admin.from("submissions").select(cols).order("created_at", { ascending: false })).data : res.data) ?? []) as Sub[];

  const [{ data: people }, { data: dets }] = await Promise.all([
    admin.from("profiles").select("id, name, login_id, status").eq("role", "student"),
    admin.from("student_details").select("student_id, school, grade"),
  ]);
  const detOf = new Map(((dets ?? []) as { student_id: string; school: string; grade: string }[]).map((d) => [d.student_id, d]));
  const kids: Kid[] = ((people ?? []) as { id: string; name: string; login_id: string; status: string }[]).map((p) => ({
    ...p,
    school: detOf.get(p.id)?.school ?? "",
    grade: detOf.get(p.id)?.grade ?? "",
  }));
  const kidOf = new Map(kids.map((k) => [k.id, k]));
  // 이름이 같은 원생(학교까지 같으면 앞에)
  const candidates = (s: Sub) =>
    kids
      .filter((k) => k.status !== "left" && sameName(s.student_name, k.name))
      .sort((a, b) => Number(norm(b.school) === norm(s.school)) - Number(norm(a.school) === norm(s.school)));

  const h = await headers();
  const formUrl = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "parah-app.vercel.app"}/`;

  const linkedN = subs.filter((s) => s.student_id).length;
  const shown = subs.filter((s) => (view === "open" ? !s.student_id : view === "linked" ? !!s.student_id : true));
  const thisMonth = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()).slice(0, 7);
  const monthN = subs.filter((s) => dayText(s.created_at).replace(/\./g, "-").startsWith(thisMonth)).length;

  return (
    <div className="p-desk">
      <Mast
        word="profile"
        title="학습성향 진단"
        note="상담 전에 받은 사전 진단, 원생에게 잇기"
        aside={<><Num n={subs.length} label="응답" /><Num n={monthN} label="이번 달" /><Num n={subs.length - linkedN} label="잇지 않음" /></>}
      />
      <ManageSide current="diagnosis" />

      <main className="p-main">
        {noSql && (
          <p className="p-alert" role="alert">
            원생 잇기 칸이 아직 없습니다. 2026-12_platform_diagnosis.sql 을 Supabase 에서 먼저 실행해 주세요. 그때까지 응답은 보이고 잇기만 막힙니다.
          </p>
        )}
        {sp.deleted && <p className="p-alert" role="status">학생 응답을 지웠습니다.</p>}
        {sp.err === "name" && <p className="p-alert" role="alert">이름이 맞지 않아 지우지 않았습니다. 이름을 그대로 다시 쳐 주세요.</p>}
        {sp.err === "fail" && <p className="p-alert" role="alert">지우지 못했습니다. 잠시 뒤 다시 해 주세요.</p>}

        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0, flexWrap: "wrap" }}>
            <h2 className="p-title">응답</h2>
            <nav className="p-segs p-segs-link" aria-label="응답 보기">
              <Link href="/d/manage/diagnosis" aria-current={view === "all" ? "page" : undefined}>모두 {subs.length}</Link>
              <Link href="/d/manage/diagnosis?v=open" aria-current={view === "open" ? "page" : undefined}>잇지 않음 {subs.length - linkedN}</Link>
              <Link href="/d/manage/diagnosis?v=linked" aria-current={view === "linked" ? "page" : undefined}>원생과 이음 {linkedN}</Link>
            </nav>
          </div>
          <div className="p-scroll">
            <table className="p-table dg-list" style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "11%" }}>응답일</th>
                  <th scope="col" style={{ width: "12%" }}>이름</th>
                  <th scope="col" style={{ width: "17%" }}>학교 · 학년</th>
                  <th scope="col">강점 · 보완</th>
                  <th scope="col" style={{ width: "8%" }}>신뢰도</th>
                  <th scope="col" style={{ width: "22%" }}>원생</th>
                  <th scope="col" style={{ width: "8%" }}><span className="sr-only">지우기</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={7} className="p-muted">{view === "open" ? "잇지 않은 응답이 없습니다." : "아직 응답이 없습니다."}</td></tr>
                )}
                {shown.map((s) => {
                  const linked = s.student_id ? kidOf.get(s.student_id) : undefined;
                  const cand = linked ? [] : candidates(s);
                  return (
                    <tr key={s.id}>
                      <td className="p-mono" style={{ whiteSpace: "nowrap" }}>{dayText(s.created_at)}</td>
                      <th scope="row"><Link href={`/d/manage/diagnosis/${s.id}`} className="p-name-link">{s.student_name}</Link></th>
                      <td>{[s.school, s.grade].filter(Boolean).join(" · ")}</td>
                      <td className="dg-tag"><b>{s.top_strengths.join(" · ") || "·"}</b> / {s.top_gaps.join(" · ") || "·"}</td>
                      <td className={s.reliability?.level === "good" ? undefined : "p-muted"}>{REL[s.reliability?.level] ?? "·"}</td>
                      <td>
                        {linked ? (
                          <span>{linked.name} <span className="p-muted p-mono" style={{ fontSize: 12 }}>{linked.login_id}</span></span>
                        ) : noSql ? (
                          <span className="p-muted">·</span>
                        ) : cand.length ? (
                          <span className="dg-pick">
                            {cand.slice(0, 2).map((k) => (
                              <form action={linkStudentAction} key={k.id}>
                                <input type="hidden" name="id" value={s.id} />
                                <input type="hidden" name="student" value={k.id} />
                                <button className="p-btn p-btn-wood" title={`${k.name} · ${[k.school, k.grade].filter(Boolean).join(" ")} · ${k.login_id}`}>
                                  {k.name} {k.school ? `· ${k.school}` : ""}에 잇기
                                </button>
                              </form>
                            ))}
                          </span>
                        ) : (
                          <Link href={`/d/manage/diagnosis/${s.id}#link`} className="p-btn p-btn-quiet">원생 고르기</Link>
                        )}
                      </td>
                      <td style={{ textAlign: "right", paddingRight: 0 }}>
                        <details className="p-pwreset p-erase">
                          <summary>지우기</summary>
                          <form action={deleteDiagnosisAction}>
                            <p>{s.student_name}의 {dayText(s.created_at)} 응답과 메모를 지웁니다. 되돌릴 수 없습니다. 확인을 위해 이름을 그대로 쳐 주세요.</p>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="from" value="list" />
                            <div>
                              <input name="confirm" placeholder={s.student_name} aria-label="지울 학생 이름" autoComplete="off" required />
                              <button className="p-btn p-btn-ember">지우기</button>
                            </div>
                          </form>
                        </details>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <aside className="p-aside">
        <div className="p-form" style={{ gap: 10 }}>
          <div className="p-kicker">진단 주소</div>
          <p className="p-note">상담 전에 학생·학부모에게 보내는 공개 진단입니다. 응답은 여기 모이고, 원장만 봅니다.</p>
          <CopyFormLink url={formUrl} />
          <div className="p-kicker" style={{ marginTop: 8 }}>원생에게 잇기</div>
          <p className="p-note">
            이름이 같은 원생이 있으면 「잇기」가 바로 보입니다. 이은 응답은 원생 「정보 수정」에서도 열립니다.
            진단 문항을 고쳐도 예전 응답은 그 학생이 본 문항 그대로 남습니다.
          </p>
        </div>
      </aside>
    </div>
  );
}
