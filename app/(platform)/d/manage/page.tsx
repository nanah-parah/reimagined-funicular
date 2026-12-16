import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import {
  ROLE_LABEL,
  statusLabel,
  nextLoginId,
  type Role,
  type Status,
} from "@/lib/platform/accounts";
import RegisterForm from "./RegisterForm";
import ManageSide, { type ManageTab } from "./ManageSide";
import EditPersonForm, { type EditTarget } from "./EditPersonForm";
import { deletePersonAction, resetPasswordAction, setBirthAction, setGuardianAction, setStatusAction, unlockAction } from "./actions";
import { maskPhone, mobileOf } from "@/lib/platform/sms";
import { MENUS_FOR, isStaffRole } from "@/lib/platform/menus";
import { dotDay, enrolledDay } from "@/lib/platform/enrolled";
import { kstDay } from "@/lib/platform/ledger";
import Link from "next/link";
import BirthPicker from "../../components/BirthPicker";

export const metadata: Metadata = { title: "관리 · parah maths" };
export const dynamic = "force-dynamic";

type Person = {
  id: string;
  login_id: string;
  name: string;
  role: Role;
  status: Status;
  locked_at: string | null;
  created_at: string;
};

const ROLE_ORDER: Role[] = ["director", "vice", "teacher", "student"];

const PERMISSIONS: [string, string, string, string][] = [
  ["학생·강사 등록과 권한 부여", "전체", "학생만", "·"],
  ["학생 기록 열람", "전체", "전체", "담당 반"],
  ["교재 배정·학습지 출제", "전체", "전체", "담당 반"],
  ["서술형 채점·오답 진단 수정", "전체", "전체", "담당 반"],
  ["풀이 영상 올리기", "전체", "전체", "전체"],
  ["출결 체크·문자 발송", "전체", "전체", "담당 반"],
  ["문자 서비스·학원 설정", "전체", "·", "·"],
];

function stamp(iso: string) {
  const d = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const g = (t: string) => d.find((p) => p.type === t)?.value ?? "";
  return `${g("month")}.${g("day")} ${g("hour")}:${g("minute")}`;
}

export default async function ManagePage({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string; err?: string; deleted?: string; edit?: string; saved?: string }> }) {
  const me = await requireRole("director", "vice");
  const sp = await searchParams;
  const tab: ManageTab = sp.tab === "teachers" || sp.tab === "roles" || sp.tab === "log" ? sp.tab : "students";
  const leftView = sp.view === "left";
  const isStaffTab = tab === "teachers";
  const admin = createSupabaseAdmin();

  const [{ data: people }, { data: details }, { data: classes }, { data: log }] = await Promise.all([
    admin.from("profiles").select("id, login_id, name, role, status, locked_at, created_at").order("login_id"),
    admin.from("student_details").select("student_id, class_id, grade"),
    admin.from("classes").select("id, name, teacher_id, co_teacher_id, capacity").order("name"),
    admin.from("audit_log").select("id, at, text").order("at", { ascending: false }).limit(tab === "log" ? 200 : 1),
  ]);

  // 생일(고양이 생일 응원). 생일 칸 SQL 을 아직 안 돌렸으면 비워 둔다
  const births = await admin.from("student_details").select("student_id, birth");
  const birthOf = new Map(births.error ? [] : ((births.data ?? []) as { student_id: string; birth: string }[]).map((b) => [b.student_id, b.birth]));
  // 학부모 번호(첫 보호자 한 분) · 출결 문자 받기
  const gs = await admin.from("guardians").select("student_id, phone, sms_attendance");
  const guardianOf = new Map<string, { phone: string; sms: boolean }>();
  for (const g of (gs.data ?? []) as { student_id: string; phone: string; sms_attendance: boolean }[])
    if (!guardianOf.has(g.student_id)) guardianOf.set(g.student_id, { phone: g.phone, sms: g.sms_attendance });
  // 선생님마다 끈 메뉴. menu_off 칸 SQL 을 아직 안 돌렸으면 null
  const menus = await admin.from("profiles").select("id, menu_off").neq("role", "student");
  const menuOffOf = menus.error ? null : new Map(((menus.data ?? []) as { id: string; menu_off: string[] | null }[]).map((m) => [m.id, m.menu_off ?? []]));
  // 학원 등록일(원장 12-16). enrolled_on 칸 SQL 을 아직 안 돌렸으면 계정 만든 날만 보인다
  const enr = await admin.from("student_details").select("student_id, enrolled_on");
  const enrolledOf = new Map(enr.error ? [] : ((enr.data ?? []) as { student_id: string; enrolled_on: string | null }[]).map((e) => [e.student_id, e.enrolled_on]));
  const dayOf = (p: Person) => enrolledDay(enrolledOf.get(p.id), p.created_at);
  const md = (b: string) => (/^\d{6}$/.test(b) ? `${Number(b.slice(2, 4))}.${Number(b.slice(4, 6))}` : "");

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
      ? classOfStudent.get(p.id) || "·"
      : (classesOfTeacher.get(p.id) ?? []).join(", ") || (p.role === "teacher" ? "·" : "전체");

  const count = (r: Role) => rows.filter((p) => p.role === r && p.status !== "left").length;
  const inTab = rows.filter((p) => (isStaffTab ? p.role !== "student" : p.role === "student"));
  const leftN = inTab.filter((p) => p.status === "left").length;
  const shown = inTab.filter((p) => (p.status === "left") === leftView);
  const here = isStaffTab ? "/d/manage?tab=teachers" : "/d/manage";
  const word = isStaffTab ? { now: "재직", left: "퇴사", title: "선생님" } : { now: "재원", left: "퇴원생", title: "원생" };
  const staffN = rows.filter((p) => p.role !== "student" && p.status !== "left").length;
  const ids = rows.map((p) => p.login_id);
  const canTouch = (p: Person) => p.id !== me.id && p.role !== "director" && (me.role === "director" || p.role === "student");
  const q = (extra: string) => (isStaffTab ? `/d/manage?tab=teachers&${extra}` : `/d/manage?${extra}`);
  const editHref = (p: Person) => q(`${leftView ? "view=left&" : ""}edit=${p.id}#edit`);
  const closeHref = leftView ? `${here}${isStaffTab ? "&" : "?"}view=left` : here;
  const saved = sp.saved ? rows.find((p) => p.id === sp.saved) : undefined;

  // 정보 고치기 — 고를 사람의 학생 정보·첫 보호자를 모두 읽는다(없는 칸은 null 로 두어 창에서 뺀다)
  const editing = sp.edit ? rows.find((p) => p.id === sp.edit && canTouch(p) && (p.role === "student") !== isStaffTab) : undefined;
  let editTarget: EditTarget | undefined;
  if (editing) {
    editTarget = { id: editing.id, loginId: editing.login_id, name: editing.name, role: editing.role, menuOff: menuOffOf ? (menuOffOf.get(editing.id) ?? []) : null };
    if (editing.role === "student") {
      const [{ data: d }, { data: g }] = await Promise.all([
        admin.from("student_details").select("*").eq("student_id", editing.id).maybeSingle(),
        admin.from("guardians").select("*").eq("student_id", editing.id).order("id").limit(1).maybeSingle(),
      ]);
      const det = (d ?? {}) as Record<string, unknown>;
      // 이 원생에게 이은 학습성향 진단(원장만, 12-16). 잇기 칸 SQL 전이면 비워 둔다
      const dg = me.role === "director" ? await admin.from("submissions").select("id, created_at").eq("student_id", editing.id).order("created_at", { ascending: false }) : null;
      const diagnoses = ((dg && !dg.error ? dg.data : []) ?? []).map((r) => ({ id: r.id as string, day: kstDay(r.created_at as string).replace(/-/g, ".") }));
      const str = (k: string) => (typeof det[k] === "string" ? (det[k] as string) : "");
      editTarget.student = {
        grade: str("grade"),
        school: str("school"),
        classId: str("class_id"),
        birth: births.error ? null : str("birth"),
        enrolled: dayOf(editing),
        enrolledAuto: kstDay(editing.created_at),
        enrolledEditable: !enr.error,
        phone: d && !("phone" in det) ? null : str("phone"),
        career: str("career_hope"),
        consentDiagnosis: det.consent_diagnosis === true,
        diagnosis: me.role === "director" ? diagnoses : undefined,
        guardian: g
          ? { name: g.name ?? "", relation: g.relation ?? "", phone: g.phone ?? "", phoneAlt: g.phone_alt ?? "", smsAttendance: !!g.sms_attendance, smsNotice: !!g.sms_notice }
          : null,
      };
    }
  }
  const seatCount = new Map<string, number>();
  for (const d of details ?? []) if (d.class_id) seatCount.set(d.class_id as string, (seatCount.get(d.class_id as string) ?? 0) + 1);
  const nameOf = new Map(rows.map((p) => [p.id, p.name]));
  const classChoices = (classes ?? []).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    count: seatCount.get(c.id as string) ?? 0,
    capacity: (c.capacity as number) ?? 4,
    teacherId: (c.teacher_id as string | null) ?? null,
    coId: (c.co_teacher_id as string | null) ?? null,
    teacherName: nameOf.get(c.teacher_id as string) ?? "",
  }));

  return (
    <div className="p-desk">
      <Mast
        word="admin"
        title={{ students: "원생", teachers: "선생님", classes: "반 편성", exams: "시험기간", diagnosis: "학습성향 진단", saju: "성향", roles: "권한", log: "활동 기록" }[tab]}
        note={{ students: "등록, 휴원과 퇴원, 비밀번호", teachers: "원장·부원장·강사, 퇴사", classes: "", exams: "", diagnosis: "", saju: "", roles: "역할마다 볼 수 있는 것", log: "누가 언제 무엇을 바꿨는지" }[tab]}
        aside={<><Num n={count("student")} label="학생" /><Num n={count("teacher")} label="강사" /><Num n={(classes ?? []).length} label="반" /></>}
      />
      <ManageSide current={tab} counts={{ students: count("student"), teachers: staffN, classes: (classes ?? []).length }} />

      <main className="p-main">
        {(tab === "students" || tab === "teachers") && (
        <section id="people" className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">{word.title}</h2>
            <nav className="p-segs p-segs-link" aria-label={`${word.title} 보기`}>
              <Link href={here} aria-current={leftView ? undefined : "page"}>{word.now} {inTab.length - leftN}</Link>
              <Link href={`${here}${isStaffTab ? "&" : "?"}view=left`} aria-current={leftView ? "page" : undefined}>{word.left} {leftN}</Link>
            </nav>
          </div>
          {leftView && (
            <p className="p-note">
              {isStaffTab ? "퇴사한 선생님은 로그인할 수 없습니다. 만든 학습지와 채점 기록은 그대로 남습니다." : "퇴원한 학생은 로그인할 수 없고, 수업과 학생 목록에서 빠집니다."} 「다시 사용」으로 언제든 되돌릴 수 있습니다.
              {me.role === "director" ? " 개인정보를 지워 달라는 요청이 오면 「완전히 지우기」를 씁니다." : ""}
            </p>
          )}
          {sp.deleted && <p className="p-alert" role="status">계정과 기록을 모두 지웠습니다.</p>}
          {saved && <p className="p-alert" role="status">{saved.name}의 정보를 저장했습니다.</p>}
          {sp.err === "ename" && <p className="p-alert" role="alert">이름을 비울 수 없습니다.</p>}
          {sp.err === "sphone" && <p className="p-alert" role="alert">학생 휴대폰은 휴대폰 번호로 적어 주세요. 예: 010-1234-5678</p>}
          {sp.err === "full" && <p className="p-alert" role="alert">그 반은 자리가 찼습니다. 반 편성에서 정원을 늘리거나 다른 반을 골라 주세요.</p>}
          {sp.err === "menusql" && <p className="p-alert" role="alert">메뉴 칸이 아직 없습니다. 메뉴 권한 SQL 을 먼저 실행해 주세요.</p>}
          {sp.err === "efail" && <p className="p-alert" role="alert">저장하지 못했습니다. 잠시 뒤 다시 해 주세요.</p>}
          {sp.err === "name" && <p className="p-alert" role="alert">이름이 맞지 않아 지우지 않았습니다. 이름을 그대로 다시 쳐 주세요.</p>}
          {sp.err === "state" && <p className="p-alert" role="alert">퇴원한 사람만 지울 수 있습니다.</p>}
          {sp.err === "fail" && <p className="p-alert" role="alert">지우지 못했습니다. 잠시 뒤 다시 해 주세요.</p>}
          {sp.err === "birth" && <p className="p-alert" role="alert">생년월일을 여섯 자리로 적어 주세요. 예: 100315</p>}
          {sp.err === "gphone" && <p className="p-alert" role="alert">학부모 번호는 휴대폰 번호로 적어 주세요. 예: 010-1234-5678</p>}
          {sp.err === "gfail" && <p className="p-alert" role="alert">학부모 번호를 저장하지 못했습니다. 잠시 뒤 다시 해 주세요.</p>}
          {sp.err === "birthsql" && <p className="p-alert" role="alert">생일 칸이 아직 없습니다. 4_시험기간_생일.sql 을 먼저 실행해 주세요.</p>}
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "16%" }}>이름</th>
                  <th scope="col" style={{ width: "10%" }}>{isStaffTab ? "역할" : "등록일"}</th>
                  <th scope="col" style={{ width: "18%" }}>반</th>
                  <th scope="col" style={{ width: "18%" }}>아이디</th>
                  <th scope="col" style={{ width: "22%" }}>상태</th>
                  <th scope="col" style={{ width: "16%" }}><span className="sr-only">바꾸기</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={6} className="p-muted">{leftView ? `${word.left === "퇴원생" ? "퇴원한 학생" : "퇴사한 선생님"}이 없습니다.` : "아직 아무도 없습니다."}</td></tr>
                )}
                {shown.map((p) => (
                  <tr key={p.id} className={editing?.id === p.id || saved?.id === p.id ? "p-row-now" : undefined}>
                    <th scope="row">{canTouch(p) ? <Link href={editHref(p)} className="p-name-link">{p.name}</Link> : p.name}</th>
                    <td className={isStaffTab ? undefined : "p-mono"} style={isStaffTab ? undefined : { whiteSpace: "nowrap" }}>
                      {isStaffTab ? ROLE_LABEL[p.role] : dotDay(dayOf(p))}
                      {isStaffRole(p.role) && menuOffOf && (() => {
                        const all = MENUS_FOR[p.role].length + 1; // 수업 더하기
                        const off = (menuOffOf.get(p.id) ?? []).filter((k) => (MENUS_FOR[p.role as "vice" | "teacher"] as string[]).includes(k)).length;
                        return off ? <span className="p-muted" style={{ display: "block", fontSize: 12 }}>메뉴 {all - off}/{all}</span> : null;
                      })()}
                    </td>
                    <td>{classLabel(p)}</td>
                    <td className="p-mono">{p.login_id}</td>
                    <td className={p.status === "active" && !p.locked_at ? undefined : "p-muted"} style={{ whiteSpace: "nowrap" }}>
                      {p.locked_at ? "잠김 · 5회 틀림" : statusLabel(p.status, p.role)}
                    </td>
                    <td style={{ textAlign: "right", paddingRight: 0 }}>
                      {canTouch(p) && p.locked_at && p.status !== "left" && (
                        <div className="p-rowacts">
                          <Link href={editHref(p)} className="p-btn p-btn-quiet" aria-current={editing?.id === p.id ? "true" : undefined}>정보 수정</Link>
                          <form action={unlockAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <button className="p-btn p-btn-wood">잠금 풀기</button>
                          </form>
                        </div>
                      )}
                      {canTouch(p) && !p.locked_at && p.status !== "left" && (
                        <div className="p-rowacts">
                          <Link href={editHref(p)} className="p-btn p-btn-quiet" aria-current={editing?.id === p.id ? "true" : undefined}>정보 수정</Link>
                          <form action={setStatusAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="status" value={p.status === "active" ? "paused" : "active"} />
                            <button className="p-btn p-btn-wood">{p.status === "active" ? "휴원으로" : "다시 사용"}</button>
                          </form>
                          <form action={setStatusAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="status" value="left" />
                            <button className="p-btn p-btn-quiet">{p.role === "student" ? "퇴원" : "퇴사"}</button>
                          </form>
                        </div>
                      )}
                      {canTouch(p) && p.status !== "left" ? (
                        <details className="p-pwreset">
                          <summary>비밀번호 처음으로</summary>
                          <form action={resetPasswordAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input name="temp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="생년월일 6자리" aria-label="임시 비밀번호" required />
                            <button className="p-btn p-btn-wood">되돌리기</button>
                          </form>
                        </details>
                      ) : null}
                      {canTouch(p) && p.role === "student" && p.status !== "left" && !births.error && (
                        <details className="p-pwreset">
                          <summary>{md(birthOf.get(p.id) ?? "") ? `생일 ${md(birthOf.get(p.id) ?? "")}` : "생일 적기"}</summary>
                          <form action={setBirthAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <BirthPicker compact defaultValue={birthOf.get(p.id) ?? ""} from={1995} />
                            <button className="p-btn p-btn-wood">적기</button>
                          </form>
                        </details>
                      )}
                      {canTouch(p) && p.role === "student" && p.status !== "left" && (() => {
                        const g = guardianOf.get(p.id);
                        const ph = mobileOf(g?.phone ?? "");
                        return (
                          <details className="p-pwreset">
                            <summary>{ph ? `학부모 ${maskPhone(ph)}${g?.sms ? "" : " · 문자 끔"}` : "학부모 번호 적기"}</summary>
                            <form action={setGuardianAction}>
                              <input type="hidden" name="id" value={p.id} />
                              <input name="phone" type="tel" inputMode="tel" placeholder="010-0000-0000" aria-label="학부모 번호" defaultValue={g?.phone ?? ""} />
                              <label className="p-check" style={{ fontSize: 12 }}><input type="checkbox" name="smsAttendance" defaultChecked={g ? g.sms : true} />출결 문자</label>
                              <button className="p-btn p-btn-wood">적기</button>
                            </form>
                          </details>
                        );
                      })()}
                      {canTouch(p) && p.status === "left" && (
                        <form action={setStatusAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="status" value="active" />
                          <button className="p-btn p-btn-wood">다시 사용</button>
                        </form>
                      )}
                      {me.role === "director" && canTouch(p) && p.status === "left" && (
                        <details className="p-pwreset p-erase">
                          <summary>완전히 지우기</summary>
                          <form action={deletePersonAction}>
                            <p>{p.name}의 {p.role === "student" ? "계정, 학생 정보, 보호자 연락처, 답과 사진, 과제, 보고서, 이은 진단 응답을" : "계정과 개인 정보를"} 모두 지웁니다. 되돌릴 수 없습니다. 확인을 위해 이름을 그대로 쳐 주세요.</p>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="tab" value={tab} />
                            <div>
                              <input name="confirm" placeholder={p.name} aria-label="지울 사람 이름" autoComplete="off" required />
                              <button className="p-btn p-btn-ember">지우기</button>
                            </div>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        )}

        {tab === "roles" && (
        <section id="roles" className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">권한</h2>
            <span className="p-note">권한은 사람이 아니라 역할에 붙습니다</span>
          </div>
          <div className="p-scroll">
            <table className="p-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "40%" }}>할 수 있는 일</th>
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
          <p className="p-note">사람마다 쓸 수 있는 메뉴는 선생님 목록의 「정보 수정」에서 고릅니다.</p>
          <p className="p-note">학생은 자기 기록만 봅니다. 다른 학생의 과제·점수·요청은 어떤 화면에서도 보이지 않습니다.</p>
        </section>
        )}

        {tab === "log" && (
        <section id="log" className="p-stack">
          <div className="p-section-head"><h2 className="p-title">활동 기록</h2><span className="p-note">최근 200줄</span></div>
          {(log ?? []).length === 0 && <p className="p-note" style={{ padding: "12px 0" }}>아직 남은 기록이 없습니다.</p>}
          {(log ?? []).map((l) => (
            <div key={l.id} style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr)", gap: 16, alignItems: "center", minHeight: 44, borderBottom: "var(--hair) solid var(--smoke)", fontSize: 13 }}>
              <span className="p-mono p-muted">{stamp(l.at)}</span>
              <span>{l.text}</span>
            </div>
          ))}
        </section>
        )}
      </main>

      {(tab === "students" || tab === "teachers") && (
      <aside className="p-aside">
        {editTarget ? (
          <EditPersonForm key={editTarget.id} who={editTarget} classes={classChoices} tab={isStaffTab ? "teachers" : "students"} closeHref={closeHref} />
        ) : (
        <RegisterForm
          key={tab}
          start={isStaffTab && me.role === "director" ? "teacher" : "student"}
          today={kstDay(new Date().toISOString())}
          classes={classChoices}
          canTeacher={me.role === "director"}
          nextIds={{ student: nextLoginId("student", ids), teacher: nextLoginId("teacher", ids) }}
        />
        )}
      </aside>
      )}
    </div>
  );
}
