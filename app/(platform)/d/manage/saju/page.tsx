import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Mast, { Num } from "../../../components/Mast";
import ManageSide from "../ManageSide";
import SajuCard, { Elements, SajuBoard } from "../../../components/SajuCard";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { computeSaju, parseBirth6, parseTime, readSaju, type Reading } from "@/lib/platform/saju";
import { DAY, oneLine } from "@/lib/platform/sajuText";
import { kstDay } from "@/lib/platform/ledger";
import { saveMySajuAction, saveStudentSajuAction } from "./actions";

export const metadata: Metadata = { title: "성향 · parah maths" };
export const dynamic = "force-dynamic";

// 학생 성향 참고용 사주(원장 12-16). 원장만 연다. 부원장은 관리 첫 화면으로 돌려보낸다.
// 상담에서 구두 동의를 받은 학생만 계산하고, 결과는 저장하지 않는다.

type Note = { person_id: string; consent_on: string | null; birth_date: string | null; birth_time: string | null };

export default async function SajuPage({ searchParams }: { searchParams: Promise<{ s?: string; err?: string; me?: string }> }) {
  const me = await requireRole("director", "vice");
  if (me.role !== "director") redirect("/d/manage");
  const sp = await searchParams;
  const admin = createSupabaseAdmin();

  const [{ data: people }, births, { data: details }, { data: classes }, notesQ] = await Promise.all([
    admin.from("profiles").select("id, name, login_id, status").eq("role", "student").neq("status", "left").order("login_id"),
    admin.from("student_details").select("student_id, birth"),
    admin.from("student_details").select("student_id, grade, class_id, career_hope"),
    admin.from("classes").select("id, name"),
    admin.from("saju_notes").select("person_id, consent_on, birth_date, birth_time"),
  ]);
  const sqlReady = !notesQ.error;
  const notes = new Map(((notesQ.data ?? []) as Note[]).map((n) => [n.person_id, n]));
  const birthOf = new Map(births.error ? [] : ((births.data ?? []) as { student_id: string; birth: string }[]).map((b) => [b.student_id, b.birth]));
  const className = new Map(((classes ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
  const dets = (details ?? []) as { student_id: string; grade: string | null; class_id: string | null; career_hope: string | null }[];
  const where = new Map(dets.map((d) => [d.student_id, [d.grade, d.class_id ? className.get(d.class_id) : ""].filter(Boolean).join(" ")]));
  const hopeOf = new Map(dets.map((d) => [d.student_id, d.career_hope ?? ""]));

  // 원장님 원국
  const mine = notes.get(me.id);
  let dir: Reading | null = null;
  if (mine?.birth_date) {
    const [y, m, d] = mine.birth_date.split("-").map(Number);
    dir = readSaju(computeSaju({ y, m, d }, parseTime(mine.birth_time)));
  }

  const students = ((people ?? []) as { id: string; name: string; login_id: string }[]).map((p) => {
    const n = notes.get(p.id);
    const b = parseBirth6(birthOf.get(p.id) ?? "");
    const r = n?.consent_on && b ? readSaju(computeSaju(b, parseTime(n.birth_time))) : null;
    return { ...p, note: n, birth: b, r, where: where.get(p.id) ?? "" };
  });
  const pick = sp.s ? students.find((x) => x.id === sp.s) : undefined;
  const consented = students.filter((x) => x.note?.consent_on).length;
  const today = kstDay(new Date().toISOString());
  const dot = (v: string) => v.replaceAll("-", ".");

  return (
    <div className="p-desk">
      <Mast
        word="admin"
        title="성향"
        note="원장님만 봅니다. 상담에서 동의를 받은 학생만 보입니다"
        aside={<><Num n={consented} of={students.length} label="동의" /></>}
      />
      <ManageSide current="saju" director />

      <main className="p-main" style={{ gap: 28 }}>
        {!sqlReady && <p className="p-alert" role="alert">성향 칸이 아직 없습니다. 14_성향_사주.sql 을 먼저 실행해 주세요.</p>}
        {sp.err === "form" && <p className="p-alert" role="alert">날짜와 시각을 다시 확인해 주세요.</p>}
        {sp.err === "sql" && <p className="p-alert" role="alert">저장하지 못했습니다. 14_성향_사주.sql 을 실행했는지 확인해 주세요.</p>}

        {pick ? (
          pick.r && pick.note?.consent_on ? (
            <SajuCard name={pick.name} r={pick.r} dir={dir} consentOn={pick.note.consent_on} hope={hopeOf.get(pick.id) ?? ""} />
          ) : (
            <div className="p-empty">
              <span>{pick.name}</span>
              <span className="p-note">
                {!pick.birth ? "생년월일이 없습니다. 원생 「정보 수정」에서 먼저 적어 주세요." : "상담에서 동의를 받은 뒤 오른쪽에 동의한 날을 적으면 보입니다."}
              </span>
            </div>
          )
        ) : null}

        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">원생</h2>
            <span className="p-note">이름을 누르면 엽니다</span>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "16%" }}>이름</th>
                  <th scope="col" style={{ width: "16%" }}>반</th>
                  <th scope="col" style={{ width: "10%" }}>일간</th>
                  <th scope="col">한 줄</th>
                  <th scope="col" style={{ width: "14%" }}>동의</th>
                </tr>
              </thead>
              <tbody>
                {students.length === 0 && <tr><td colSpan={5} className="p-muted">아직 학생이 없습니다.</td></tr>}
                {students.map((x) => (
                  <tr key={x.id} className={pick?.id === x.id ? "p-row-now" : undefined}>
                    <th scope="row"><Link href={`/d/manage/saju?s=${x.id}`} className="p-name-link" scroll={false}>{x.name}</Link></th>
                    <td>{x.where || "·"}</td>
                    <td>{x.r ? <span className={`sj-daychip sj-el${Math.floor(x.r.dayStem / 2)}`}>{DAY[x.r.dayStem].name}</span> : <span className="p-muted">·</span>}</td>
                    <td className={x.r ? undefined : "p-muted"}>{x.r ? oneLine(x.r.dayStem, x.r.groupCount, x.r.strength.label) : !x.birth ? "생년월일 없음" : "동의 전"}</td>
                    <td className="p-mono" style={{ whiteSpace: "nowrap" }}>{x.note?.consent_on ? dot(x.note.consent_on) : <span className="p-muted">·</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 24 }}>
        {pick && (
          <form action={saveStudentSajuAction} className="p-form" key={pick.id}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <h2 className="p-title" style={{ fontSize: 20 }}>{pick.name}</h2>
              <Link href="/d/manage/saju" className="p-link-btn" scroll={false}>닫기</Link>
            </div>
            <input type="hidden" name="id" value={pick.id} />
            <div className="p-field">
              생년월일
              <span style={{ fontSize: 14 }}>{pick.birth ? `${pick.birth.y}.${pick.birth.m}.${pick.birth.d} · 양력` : "없음 · 원생 정보 수정에서 적기"}</span>
            </div>
            <label className="p-field">
              태어난 시각 · 모르면 비움
              <input name="birthTime" type="time" defaultValue={pick.note?.birth_time?.slice(0, 5) ?? ""} />
            </label>
            <div className="p-kicker">동의</div>
            <label className="p-check">
              <input type="checkbox" name="consent" defaultChecked={!!pick.note?.consent_on} />
              상담에서 개인 학습성향 판단자료로 쓴다는 동의를 구두로 받았습니다
            </label>
            <label className="p-field">
              동의 받은 날
              <input name="consentOn" type="date" defaultValue={pick.note?.consent_on ?? today} />
            </label>
            <p className="p-note">체크를 풀고 저장하면 이 학생의 성향은 다시 보이지 않습니다. 사주 글자는 저장하지 않고 열 때마다 셉니다.</p>
            <button className="p-btn p-btn-ember" disabled={!sqlReady}>저장</button>
          </form>
        )}

        <section className="p-form sj-mine">
          <div className="p-kicker">원장님 원국</div>
          {dir ? (
            <>
              <SajuBoard r={dir} compact />
              <Elements r={dir} />
              <p className="p-note">{DAY[dir.dayStem].name} · {DAY[dir.dayStem].image}. 학생마다 「원장님과 함께」를 이 원국과 맞춰 봅니다.</p>
            </>
          ) : (
            <p className="p-note">생년월일을 적으면 학생마다 원장님 수업과 맞물리는 자리를 함께 봅니다.</p>
          )}
          <details open={!dir || sp.me === "1"}>
            <summary className="p-link-btn">{dir ? "고치기" : "적기"}</summary>
            <form action={saveMySajuAction} className="p-stack" style={{ gap: 10, marginTop: 10 }}>
              <input type="hidden" name="back" value={pick ? `/d/manage/saju?s=${pick.id}` : "/d/manage/saju"} />
              <label className="p-field">생년월일 · 양력<input name="birthDate" type="date" defaultValue={mine?.birth_date ?? ""} /></label>
              <label className="p-field">태어난 시각 · 모르면 비움<input name="birthTime" type="time" defaultValue={mine?.birth_time?.slice(0, 5) ?? ""} /></label>
              <button className="p-btn p-btn-wood" disabled={!sqlReady}>저장</button>
            </form>
          </details>
        </section>
      </aside>
    </div>
  );
}
