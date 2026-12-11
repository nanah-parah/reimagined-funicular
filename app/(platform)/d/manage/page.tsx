import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import {
  ROLE_LABEL,
  STATUS_LABEL,
  nextLoginId,
  type Role,
  type Status,
} from "@/lib/platform/accounts";
import RegisterForm from "./RegisterForm";
import ManageSide from "./ManageSide";
import { resetPasswordAction, setStatusAction, unlockAction } from "./actions";

export const metadata: Metadata = { title: "관리 · parah maths" };
export const dynamic = "force-dynamic";

type Person = {
  id: string;
  login_id: string;
  name: string;
  role: Role;
  status: Status;
  locked_at: string | null;
};

const ROLE_ORDER: Role[] = ["director", "vice", "teacher", "student"];

const PERMISSIONS: [string, string, string, string][] = [
  ["학생·강사 등록과 권한 부여", "전체", "학생만", "—"],
  ["학생 기록 열람", "전체", "전체", "담당 반"],
  ["교재 배정·학습지 출제", "전체", "전체", "담당 반"],
  ["서술형 채점·오답 진단 수정", "전체", "전체", "담당 반"],
  ["풀이 영상 올리기", "전체", "전체", "전체"],
  ["출결 체크·문자 발송", "전체", "전체", "담당 반"],
  ["문자 서비스·학원 설정", "전체", "—", "—"],
];

function stamp(iso: string) {
  const d = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const g = (t: string) => d.find((p) => p.type === t)?.value ?? "";
  return `${g("month")}.${g("day")} ${g("hour")}:${g("minute")}`;
}

export default async function ManagePage() {
  const me = await requireRole("director", "vice");
  const admin = createSupabaseAdmin();

  const [{ data: people }, { data: details }, { data: classes }, { data: log }] = await Promise.all([
    admin.from("profiles").select("id, login_id, name, role, status, locked_at").order("login_id"),
    admin.from("student_details").select("student_id, class_id, grade"),
    admin.from("classes").select("id, name, teacher_id").order("name"),
    admin.from("audit_log").select("id, at, text").order("at", { ascending: false }).limit(12),
  ]);

  const rows = ((people ?? []) as Person[]).sort(
    (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.login_id.localeCompare(b.login_id)
  );
  const className = new Map((classes ?? []).map((c) => [c.id as string, c.name as string]));
  const classOfStudent = new Map(
    (details ?? []).map((d) => [d.student_id as string, [d.grade, className.get(d.class_id as string)].filter(Boolean).join(" ")])
  );
  const classesOfTeacher = new Map<string, string[]>();
  for (const c of classes ?? []) {
    if (!c.teacher_id) continue;
    classesOfTeacher.set(c.teacher_id, [...(classesOfTeacher.get(c.teacher_id) ?? []), c.name]);
  }
  const classLabel = (p: Person) =>
    p.role === "student"
      ? classOfStudent.get(p.id) || "—"
      : (classesOfTeacher.get(p.id) ?? []).join(", ") || (p.role === "teacher" ? "—" : "전체");

  const count = (r: Role) => rows.filter((p) => p.role === r && p.status !== "left").length;
  const ids = rows.map((p) => p.login_id);
  const year = new Date().getFullYear();
  const canTouch = (p: Person) => p.id !== me.id && p.role !== "director" && (me.role === "director" || p.role === "student");

  return (
    <div className="p-desk">
      <Mast
        word="admin"
        title="사람 · 권한 · 기록"
        note="학원 아이디를 내주고, 역할마다 볼 수 있는 것을 정합니다"
        aside={<><Num n={count("student")} label="학생" /><Num n={count("teacher")} label="강사" /><Num n={(classes ?? []).length} label="반" /></>}
      />
      <ManageSide current="people" people={rows.length} classes={(classes ?? []).length} />

      <main className="p-main">
        <section id="people" className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">사람</h2>
            <span className="p-note">학생 {count("student")} · 강사 {count("teacher")} · 원장 {count("director") + count("vice")}</span>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "16%" }}>name</th>
                  <th scope="col" style={{ width: "10%" }}>role</th>
                  <th scope="col" style={{ width: "18%" }}>class</th>
                  <th scope="col" style={{ width: "18%" }}>login id</th>
                  <th scope="col" style={{ width: "22%" }}>status</th>
                  <th scope="col" style={{ width: "16%" }}><span className="sr-only">바꾸기</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td>{ROLE_LABEL[p.role]}</td>
                    <td>{classLabel(p)}</td>
                    <td className="p-mono">{p.login_id}</td>
                    <td className={p.status === "active" && !p.locked_at ? undefined : "p-muted"} style={{ whiteSpace: "nowrap" }}>
                      {p.locked_at ? "잠김 · 5회 틀림" : STATUS_LABEL[p.status]}
                    </td>
                    <td style={{ textAlign: "right", paddingRight: 0 }}>
                      {canTouch(p) && p.locked_at && (
                        <form action={unlockAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <button className="p-btn p-btn-wood">잠금 풀기</button>
                        </form>
                      )}
                      {canTouch(p) && !p.locked_at && (
                        <form action={setStatusAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="status" value={p.status === "active" ? "paused" : "active"} />
                          <button className="p-btn p-btn-wood">{p.status === "active" ? "휴원으로" : "다시 사용"}</button>
                        </form>
                      )}
                      {canTouch(p) ? (
                        <details className="p-pwreset">
                          <summary>비밀번호 처음으로</summary>
                          <form action={resetPasswordAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input name="temp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="생년월일 6자리" aria-label="임시 비밀번호" required />
                            <button className="p-btn p-btn-wood">되돌리기</button>
                          </form>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="roles" className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">권한</h2>
            <span className="p-note">권한은 사람이 아니라 역할에 붙습니다</span>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "40%" }}>permission</th>
                  <th scope="col">원장</th>
                  <th scope="col">부원장</th>
                  <th scope="col">강사</th>
                </tr>
              </thead>
              <tbody>
                {PERMISSIONS.map(([what, d, v, t]) => (
                  <tr key={what}>
                    <th scope="row" style={{ fontWeight: 400 }}>{what}</th>
                    <td>{d}</td>
                    <td className={v === "전체" ? undefined : "p-muted"}>{v}</td>
                    <td className={t === "전체" || t === "담당 반" ? undefined : "p-muted"}>{t}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="p-note">학생은 자기 기록만 봅니다. 다른 학생의 과제·점수·요청은 어떤 화면에서도 보이지 않습니다.</p>
        </section>

        <section id="log" className="p-stack">
          <div className="p-section-head"><h2 className="p-title">기록</h2></div>
          {(log ?? []).length === 0 && <p className="p-note" style={{ padding: "12px 0" }}>아직 남은 기록이 없습니다.</p>}
          {(log ?? []).map((l) => (
            <div key={l.id} style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr)", gap: 16, alignItems: "center", minHeight: 44, borderBottom: "var(--hair) solid var(--smoke)", fontSize: 13 }}>
              <span className="p-mono p-muted">{stamp(l.at)}</span>
              <span>{l.text}</span>
            </div>
          ))}
        </section>
      </main>

      <aside className="p-aside">
        <RegisterForm
          canTeacher={me.role === "director"}
          nextIds={{ student: nextLoginId("student", ids, year), teacher: nextLoginId("teacher", ids, year) }}
        />
      </aside>
    </div>
  );
}
