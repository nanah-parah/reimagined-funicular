import type { Metadata } from "next";
import Mast, { Num } from "../../../components/Mast";
import Link from "next/link";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { ROLE_LABEL, type Role } from "@/lib/platform/accounts";
import { TEACHING_ROLES, seats } from "@/lib/platform/classes";
import ManageSide from "../ManageSide";
import {
  createClassAction,
  deleteClassAction,
  saveClassAction,
  seatStudentAction,
  unseatStudentAction,
} from "./actions";

export const metadata: Metadata = { title: "반 · parah maths" };
export const dynamic = "force-dynamic";

type Klass = { id: string; name: string; schedule: string; capacity: number; teacher_id: string | null; co_teacher_id: string | null };
type Person = { id: string; name: string; role: Role; login_id: string; status: string };

export default async function ClassesPage({ searchParams }: { searchParams: Promise<{ c?: string; error?: string }> }) {
  const me = await requireRole("director", "vice");
  const { c: selected, error } = await searchParams;
  const admin = createSupabaseAdmin();
  const [{ data: classesRaw }, { data: peopleRaw }, { data: details }] = await Promise.all([
    admin.from("classes").select("id, name, schedule, capacity, teacher_id, co_teacher_id").order("name"),
    admin.from("profiles").select("id, name, role, login_id, status").order("login_id"),
    admin.from("student_details").select("student_id, class_id, school, grade"),
  ]);
  const classes = (classesRaw ?? []) as Klass[];
  const people = (peopleRaw ?? []) as Person[];
  const byId = new Map(people.map((p) => [p.id, p]));
  const staff = people
    .filter((p) => p.status === "active" && TEACHING_ROLES.includes(p.role))
    .sort((a, b) => TEACHING_ROLES.indexOf(a.role) - TEACHING_ROLES.indexOf(b.role) || a.login_id.localeCompare(b.login_id));
  const detailOf = new Map((details ?? []).map((d) => [d.student_id as string, d]));
  const membersOf = (classId: string) =>
    people.filter((p) => p.role === "student" && p.status !== "left" && detailOf.get(p.id)?.class_id === classId);
  const current = classes.find((k) => k.id === selected) ?? classes[0];
  const className = new Map(classes.map((k) => [k.id, k.name]));
  const who = (id: string | null) => {
    const p = id ? byId.get(id) : undefined;
    if (!p) return "정하지 않음";
    return p.role === "teacher" ? p.name : `${p.name}${p.name === ROLE_LABEL[p.role] ? "" : ` · ${ROLE_LABEL[p.role]}`}`;
  };

  // 반 목록 묶음 순서: 선생님 목록 순(원장·부원장·강사), 그 밖의 사람, 담당 없음
  const rank = (id: string | null) => (id === null ? 1e6 : staff.findIndex((p) => p.id === id) + 1 || 1e5);

  const members = current ? membersOf(current.id) : [];
  const seat = current ? seats(members.length, current.capacity) : null;
  // 넣을 수 있는 학생: 반이 없는 학생 먼저, 그다음 다른 반 학생(옮기기)
  const candidates = people
    .filter((p) => p.role === "student" && p.status === "active" && detailOf.get(p.id)?.class_id !== current?.id)
    .sort((a, b) => Number(Boolean(detailOf.get(a.id)?.class_id)) - Number(Boolean(detailOf.get(b.id)?.class_id)) || a.login_id.localeCompare(b.login_id));

  return (
    <div className="p-desk">
      <Mast word="admin" title="반 편성" note="담당 선생님은 원장·부원장·강사 누구나 맡을 수 있습니다" aside={<Num n={classes.length} label="반" />} />
      <ManageSide current="classes" counts={{ classes: classes.length }} director={me.role === "director"} />

      <main className="p-main">
        <section className="p-stack" style={{ gap: 12 }}>
          <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h2 className="p-title">반 목록</h2>
          </div>
          {classes.length === 0 ? (
            <div className="p-empty">
              <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>아직 반이 없습니다</span>
              <span className="p-note">오른쪽 아래에서 새 반을 만들면 이 자리에 놓입니다.</span>
            </div>
          ) : (
            <div className="p-scroll">
              <table className="p-table" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "30%" }}>반</th>
                    <th scope="col" style={{ width: "26%" }}>수업 시간</th>
                    <th scope="col" style={{ width: "24%" }}>함께 보는</th>
                    <th scope="col">학생</th>
                  </tr>
                </thead>
                {/* 담당 선생님별로 묶는다(원장 12-16). 원장·부원장·강사 순, 담당이 없는 반은 맨 끝 */}
                {[...new Set(classes.map((k) => k.teacher_id ?? null))]
                  .sort((a, b) => rank(a) - rank(b))
                  .map((tid) => ({ tid, ks: classes.filter((k) => (k.teacher_id ?? null) === tid) }))
                  .map(({ tid, ks }) => {
                    const total = ks.reduce((n, k) => n + membersOf(k.id).length, 0);
                    return (
                      <tbody key={tid ?? "none"} className="p-group">
                        <tr className="p-group-head">
                          <th scope="rowgroup" colSpan={4}>
                            <span className={tid ? undefined : "p-muted"}>{who(tid)}</span>
                            <span className="p-muted p-mono"> · {ks.length}반 · 학생 {total}</span>
                          </th>
                        </tr>
                        {ks.map((k) => {
                          const n = membersOf(k.id).length;
                          const on = k.id === current?.id;
                          return (
                            <tr key={k.id} style={on ? { background: "var(--glass)" } : undefined}>
                              <th scope="row">
                                <Link href={`/d/manage/classes?c=${k.id}`} aria-current={on ? "true" : undefined} style={{ fontWeight: on ? 700 : 500 }}>
                                  {k.name}
                                </Link>
                              </th>
                              <td className="p-muted">{k.schedule || "·"}</td>
                              <td className={k.co_teacher_id ? undefined : "p-muted"}>{k.co_teacher_id ? byId.get(k.co_teacher_id)?.name : "·"}</td>
                              <td className="p-mono">{seats(n, k.capacity).label}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    );
                  })}
              </table>
            </div>
          )}
          <p className="p-note">반을 옮겨도 학생의 과제·오답·기록은 그대로 따라갑니다. 담당 선생님과 함께 보는 선생님은 이 반 학생의 기록만 봅니다.</p>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 24 }}>
        {error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{error}</p>}

        {current && seat && (
          <div className="p-form" style={{ gap: 18 }}>
            <form action={saveClassAction} className="p-stack" style={{ gap: 14 }}>
              <input type="hidden" name="id" value={current.id} />
              <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
                <h2 className="p-title">{current.name}</h2>
                <span className="p-mono" style={{ fontSize: 13 }}>{seat.label}</span>
              </div>
              <div className="p-grid2">
                <label className="p-field">반 이름<input name="name" defaultValue={current.name} required /></label>
                <label className="p-field">요일 · 시간<input name="schedule" defaultValue={current.schedule} placeholder="화·목 18:00" /></label>
              </div>

              <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
                <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>담당 선생님</legend>
                {staff.map((p) => (
                  <label key={p.id} className="p-check">
                    <input type="radio" name="teacher" value={p.id} defaultChecked={current.teacher_id === p.id} />
                    <span>{p.name}<span className="p-muted"> · {ROLE_LABEL[p.role]}</span></span>
                  </label>
                ))}
                <label className="p-check">
                  <input type="radio" name="teacher" value="" defaultChecked={!current.teacher_id} />
                  <span className="p-muted">정하지 않음</span>
                </label>
              </fieldset>

              <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
                <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>함께 보는 선생님 · 기록 열람만</legend>
                {/* 원장은 늘 모든 반을 보므로 뺀다(원장 12-16). 부원장은 남긴다: 함께 보는 반이 그 사람의 수업 첫 화면 반 카드로 뜬다 */}
                {staff.filter((p) => p.role !== "director").map((p) => (
                  <label key={p.id} className="p-check">
                    <input type="radio" name="co" value={p.id} defaultChecked={current.co_teacher_id === p.id} />
                    <span>{p.name}<span className="p-muted"> · {ROLE_LABEL[p.role]}</span></span>
                  </label>
                ))}
                <label className="p-check">
                  <input type="radio" name="co" value="" defaultChecked={!current.co_teacher_id} />
                  <span className="p-muted">없음</span>
                </label>
              </fieldset>

              <label className="p-field" style={{ maxWidth: 140 }}>
                정원
                <input name="capacity" type="number" min={1} max={30} defaultValue={current.capacity} />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button className="p-btn p-btn-wood" style={{ height: 36 }}>저장</button>
              </div>
            </form>

            <div className="p-stack" style={{ gap: 0 }}>
              <div className="p-kicker">학생</div>
              {members.length === 0 && <p className="p-note" style={{ padding: "10px 0" }}>아직 학생이 없습니다.</p>}
              {members.map((p) => {
                const d = detailOf.get(p.id);
                return (
                  <form key={p.id} action={unseatStudentAction} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44, borderBottom: "var(--hair) solid var(--smoke)" }}>
                    <input type="hidden" name="classId" value={current.id} />
                    <input type="hidden" name="studentId" value={p.id} />
                    <span>{p.name}<span className="p-muted" style={{ fontSize: 12 }}>{d?.school ? ` · ${d.school}` : ""}</span></span>
                    <button className="p-link-btn">빼기</button>
                  </form>
                );
              })}
              {seat.full ? (
                <p className="p-note" style={{ paddingTop: 10 }}>{current.capacity}자리가 찼습니다.</p>
              ) : candidates.length > 0 ? (
                <form action={seatStudentAction} style={{ display: "flex", gap: 8, alignItems: "flex-end", paddingTop: 12 }}>
                  <input type="hidden" name="classId" value={current.id} />
                  <label className="p-field" style={{ flex: 1 }}>
                    학생 넣기
                    <select name="studentId" required defaultValue="">
                      <option value="" disabled>학생 고르기</option>
                      {candidates.map((p) => {
                        const from = className.get(detailOf.get(p.id)?.class_id ?? "");
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.login_id}{from ? ` · 지금 ${from}` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <button className="p-btn p-btn-wood" style={{ height: 40 }}>넣기</button>
                </form>
              ) : (
                <p className="p-note" style={{ paddingTop: 10 }}>넣을 수 있는 학생이 없습니다. 관리 → 사람에서 먼저 등록해 주세요.</p>
              )}
            </div>

            {me.role === "director" && (
              <details className="p-pwreset p-erase p-erase-wide">
                <summary>이 반 지우기</summary>
                <form action={deleteClassAction}>
                  <p>
                    {current.name} 반을 지웁니다.{members.length ? ` 학생 ${members.length}명은 반 없음으로 바뀌고, 이 반에 낸 숙제는 학생마다 개인 숙제로 옮겨 둡니다.` : ""} 답, 출결, 보고서는 그대로 남습니다. 되돌릴 수 없습니다. 확인을 위해 반 이름을 그대로 쳐 주세요.
                  </p>
                  <input type="hidden" name="id" value={current.id} />
                  <div>
                    <input name="confirm" placeholder={current.name} aria-label="지울 반 이름" autoComplete="off" required />
                    <button className="p-btn p-btn-ember">지우기</button>
                  </div>
                </form>
              </details>
            )}
          </div>
        )}

        <form action={createClassAction} className="p-stack" style={{ gap: 10, background: "var(--paper-raised)", padding: 20, borderTop: "var(--line) solid var(--pine)" }}>
          <div className="p-kicker" style={{ borderBottom: 0, paddingBottom: 0 }}>새 반</div>
          <div className="p-grid2">
            <label className="p-field">반 이름<input name="name" placeholder="고1 화목반" required /></label>
            <label className="p-field">요일 · 시간<input name="schedule" placeholder="화·목 18:00" /></label>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button className="p-btn p-btn-wood" style={{ height: 36 }}>새 반 만들기</button>
          </div>
        </form>
      </aside>
    </div>
  );
}
