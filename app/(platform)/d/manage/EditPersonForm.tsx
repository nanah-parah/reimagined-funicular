import Link from "next/link";
import { updatePersonAction } from "./actions";
import type { Role } from "@/lib/platform/accounts";
import StaffAccess from "./StaffAccess";
import ClassPicks from "./ClassPicks";
import BirthPicker from "../../components/BirthPicker";
import Choose from "../../components/Choose";
import { GRADES, splitGrade } from "@/lib/platform/grades";

// 등록한 사람의 정보 고치기(원장 요청 12-16). 오른쪽 '새로 등록' 자리에 같은 짜임으로 열린다.
// 아이디는 바꾸지 않는다. 생년월일을 고쳐도 비밀번호는 그대로다(비밀번호는 목록의 「비밀번호 처음으로」).

export type EditTarget = {
  id: string;
  loginId: string;
  name: string;
  role: Role;
  menuOff?: string[] | null; // 선생님만. null = 메뉴 칸 SQL 아직
  student?: {
    grade: string;
    school: string;
    classId: string;
    birth: string | null; // null = 생일 칸이 아직 없음
    enrolled: string; // 학원 등록일(YYYY-MM-DD). 적어 둔 날이 없으면 계정 만든 날
    enrolledAuto: string; // 계정 만든 날
    enrolledEditable: boolean; // 등록일 칸 SQL 을 돌렸는가
    phone: string | null; // null = 학생 휴대폰 칸이 아직 없음
    career: string;
    consentDiagnosis: boolean;
    diagnosis?: { id: string; day: string }[]; // 이은 학습성향 진단(원장에게만 넘긴다)
    guardian: { name: string; relation: string; phone: string; phoneAlt: string; smsAttendance: boolean; smsNotice: boolean } | null;
  };
};

// 반 편성의 반 — 학생 반 고르기(정원)와 선생님 맡을 반(담당·보조)에 함께 쓴다
export type ClassChoice = { id: string; name: string; count: number; capacity: number; teacherId: string | null; coId: string | null; teacherName: string };

export default function EditPersonForm({
  who,
  classes,
  tab,
  closeHref,
}: {
  who: EditTarget;
  classes: ClassChoice[];
  tab: "students" | "teachers";
  closeHref: string;
}) {
  const st = who.student;
  const gs = st ? splitGrade(st.grade, st.school) : null; // 예전 '고1 · 만수고' 한 칸 글은 나눠서 보인다
  const g = st?.guardian;
  return (
    <form id="edit" action={updatePersonAction} className="p-form" autoComplete="off">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <h2 className="p-title" style={{ fontSize: 20 }}>정보 수정</h2>
        <Link href={closeHref} className="p-link-btn" scroll={false}>닫기</Link>
      </div>
      <input type="hidden" name="id" value={who.id} />
      <input type="hidden" name="tab" value={tab} />

      <div className="p-glass" style={{ display: "grid", gridTemplateColumns: "72px minmax(0,1fr)", rowGap: 6, fontSize: 12 }}>
        <span className="p-muted">아이디</span>
        <span className="p-mono">{who.loginId}</span>
      </div>

      <div className="p-kicker">{st ? "학생" : "선생님"}</div>
      <label className="p-field">이름<input name="name" required defaultValue={who.name} /></label>
      {!st && <ClassPicks classes={classes} who={who.id} />}
      {!st && (who.role === "vice" || who.role === "teacher") && <StaffAccess role={who.role} off={who.menuOff ?? null} />}

      {st && (
        <>
          <div className="p-grid2">
            <label className="p-field">
              학년
              <Choose
                name="grade"
                defaultValue={gs!.grade}
                options={[
                  ...GRADES.map((g) => ({ value: g, label: g })),
                  ...(gs!.grade && !(GRADES as readonly string[]).includes(gs!.grade) ? [{ value: gs!.grade, label: `${gs!.grade} · 예전 글` }] : []),
                ]}
              />
            </label>
            <label className="p-field">학교<input name="school" placeholder="만수고" defaultValue={gs!.school} /></label>
            <input type="hidden" name="gradeWas" value={st.grade} />
          </div>
          <label className="p-field">
            반
            <Choose
              name="classId"
              defaultValue={st.classId}
              placeholder="반 없음"
              options={[
                { value: "", label: "반 없음" },
                ...classes.map((c) => {
                  const full = c.count >= c.capacity && c.id !== st.classId;
                  return { value: c.id, label: `${c.name} · ${c.count}/${c.capacity}${full ? " 자리 없음" : ""}`, disabled: full };
                }),
              ]}
            />
          </label>
          {st.enrolledEditable ? (
            <label className="p-field">
              학원 등록일
              <input name="enrolledOn" type="date" defaultValue={st.enrolled} />
              <input type="hidden" name="enrolledAuto" value={st.enrolledAuto} />
            </label>
          ) : (
            <div className="p-field">학원 등록일<span style={{ fontSize: 14, color: "var(--pine)" }}>{st.enrolled.replaceAll("-", ".")} · 계정 만든 날</span></div>
          )}
          {st.birth !== null && (
            <div className="p-field">
              생년월일 · 생일 응원
              <BirthPicker defaultValue={st.birth} from={1995} />
            </div>
          )}
          {st.phone !== null && (
            <label className="p-field">학생 휴대폰 · 선택<input name="studentPhone" type="tel" placeholder="010-0000-0000" defaultValue={st.phone} /></label>
          )}
          <label className="p-field">희망 진로·계열 · 선택<input name="career" placeholder="입시 상담에 씁니다" defaultValue={st.career} /></label>

          <div className="p-kicker">보호자</div>
          <div className="p-grid2" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)" }}>
            <label className="p-field">보호자 이름<input name="guardianName" defaultValue={g?.name ?? ""} /></label>
            <label className="p-field">관계<input name="relation" placeholder="어머니" defaultValue={g?.relation ?? ""} /></label>
          </div>
          <label className="p-field">보호자 연락처 · 출결 문자·공지<input name="phone" type="tel" placeholder="010-0000-0000" defaultValue={g?.phone ?? ""} /></label>
          <label className="p-field">보조 연락처 · 선택<input name="phoneAlt" type="tel" placeholder="주 연락처가 닿지 않을 때" defaultValue={g?.phoneAlt ?? ""} /></label>
          <div className="p-stack" style={{ gap: 8 }}>
            <label className="p-check"><input type="checkbox" name="smsAttendance" defaultChecked={g ? g.smsAttendance : true} />출결 문자 받기</label>
            <label className="p-check"><input type="checkbox" name="smsNotice" defaultChecked={g?.smsNotice ?? false} />공지 문자 받기</label>
          </div>

          <div className="p-kicker">동의</div>
          <label className="p-check"><input type="checkbox" name="consentDiagnosis" defaultChecked={st.consentDiagnosis} />[선택] 학습 성향 사전 진단 응답을 원장이 첫 수업 설계와 상담 자료로만 봅니다</label>
          {st.diagnosis && (
            <p className="p-note">
              학습성향 진단{" "}
              {st.diagnosis.length ? (
                st.diagnosis.map((d, i) => (
                  <span key={d.id}>{i ? " · " : ""}<Link href={`/d/manage/diagnosis/${d.id}`} className="p-name-link">{d.day} 결과지</Link></span>
                ))
              ) : (
                <>아직 이은 응답이 없습니다. <Link href="/d/manage/diagnosis?v=open" className="p-name-link">진단 응답에서 잇기</Link></>
              )}
            </p>
          )}
        </>
      )}

      <p className="p-note">
        아이디와 비밀번호는 그대로입니다.{st ? " 생년월일을 고쳐도 비밀번호는 바뀌지 않습니다." : " 고른 반은 반 편성에도 그대로 담당으로 보입니다."}
      </p>

      <button className="p-btn p-btn-ember">저장</button>
    </form>
  );
}
