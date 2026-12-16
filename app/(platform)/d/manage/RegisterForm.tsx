"use client";

import { useActionState, useState } from "react";
import { registerAction, type RegisterState } from "./actions";
import StaffAccess from "./StaffAccess";
import ClassPicks from "./ClassPicks";
import type { ClassChoice } from "./EditPersonForm";
import BirthPicker from "../../components/BirthPicker";
import Choose from "../../components/Choose";
import { GRADES } from "@/lib/platform/grades";

const INITIAL: RegisterState = { ok: false, message: "" };

export default function RegisterForm({ canTeacher, nextIds, start = "student", today, classes }: { canTeacher: boolean; nextIds: { student: string; teacher: string }; start?: "student" | "teacher"; today: string; classes: ClassChoice[] }) {
  const [state, action, pending] = useActionState(registerAction, INITIAL);
  const [kind, setKind] = useState<"student" | "teacher">(start);
  // 등록이 끝나면 칸을 비우기 위해 key 를 바꾼다.
  const formKey = state.ok ? state.loginId : "fresh";

  return (
    <form key={formKey} action={action} className="p-form">
      <h2 className="p-title" style={{ fontSize: 20 }}>새로 등록</h2>

      {state.ok && (
        <div className="p-glass" role="status" style={{ display: "grid", gridTemplateColumns: "72px minmax(0,1fr)", rowGap: 6, fontSize: 13 }}>
          <span className="p-muted">발급</span>
          <span><b className="p-mono">{state.loginId}</b> · {state.name}</span>
          <span className="p-muted">첫 비번</span>
          <span>생년월일 여섯 자리</span>
        </div>
      )}

      {canTeacher && (
        <div role="radiogroup" aria-label="역할" className="p-seg">
          <label>
            <input type="radio" name="kind" value="student" checked={kind === "student"} onChange={() => setKind("student")} />
            학생
          </label>
          <label>
            <input type="radio" name="kind" value="teacher" checked={kind === "teacher"} onChange={() => setKind("teacher")} />
            선생님
          </label>
        </div>
      )}
      {!canTeacher && <input type="hidden" name="kind" value="student" />}

      <div className="p-kicker">{kind === "student" ? "학생" : "선생님"}</div>
      <label className="p-field">이름<input name="name" required autoComplete="off" /></label>

      {kind === "student" ? (
        <>
          <div className="p-grid2">
            <label className="p-field">
              학년
              <Choose name="grade" required options={GRADES.map((g) => ({ value: g, label: g }))} />
            </label>
            <label className="p-field">학교<input name="school" placeholder="만수고" autoComplete="off" /></label>
          </div>
          <label className="p-field">
            반
            <Choose
              name="classId"
              placeholder="반 없음"
              options={[
                { value: "", label: "반 없음" },
                ...classes.map((c) => ({
                  value: c.id,
                  label: `${c.name} · ${c.count}/${c.capacity}${c.count >= c.capacity ? " 자리 없음" : ""}`,
                  disabled: c.count >= c.capacity,
                })),
              ]}
            />
          </label>
        </>
      ) : (
        <>
          <ClassPicks classes={classes} />
          <StaffAccess />
        </>
      )}

      <div className="p-field">
        생년월일 · 첫 비밀번호는 여섯 자리(예: 100315)
        <BirthPicker key={kind} required from={kind === "student" ? 1995 : 1950} />
      </div>

      {kind === "student" && (
        <>
          <label className="p-field">학원 등록일 · 오늘이 아니면 고칩니다<input name="enrolledOn" type="date" defaultValue={today} /></label>
          <label className="p-field">학생 휴대폰 · 선택<input name="studentPhone" type="tel" placeholder="010-0000-0000" autoComplete="off" /></label>
          <label className="p-field">희망 진로·계열 · 선택<input name="career" placeholder="입시 상담에 씁니다" /></label>

          <div className="p-kicker">보호자</div>
          <div className="p-grid2" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)" }}>
            <label className="p-field">보호자 이름<input name="guardianName" /></label>
            <label className="p-field">관계<input name="relation" placeholder="어머니" /></label>
          </div>
          <label className="p-field">보호자 연락처 · 출결 문자·공지<input name="phone" type="tel" placeholder="010-0000-0000" /></label>
          <label className="p-field">보조 연락처 · 선택<input name="phoneAlt" type="tel" placeholder="주 연락처가 닿지 않을 때" /></label>
          <div className="p-stack" style={{ gap: 8 }}>
            <label className="p-check"><input type="checkbox" name="smsAttendance" defaultChecked />출결 문자 받기</label>
            <label className="p-check"><input type="checkbox" name="smsNotice" />공지 문자 받기</label>
          </div>

          <div className="p-kicker">동의</div>
          <div className="p-stack" style={{ gap: 8 }}>
            <label className="p-check"><input type="checkbox" name="consentPrivacy" required />[필수] 개인정보 수집·이용 · 위 항목과 쓰임</label>
            <label className="p-check"><input type="checkbox" name="consentDiagnosis" />[선택] 학습 성향 사전 진단 응답을 원장이 첫 수업 설계와 상담 자료로만 봅니다</label>
          </div>
          <p className="p-note">만 14세 미만이면 보호자 동의가 필수로 바뀝니다. 퇴원하면 1년 보관 후 삭제합니다.</p>
        </>
      )}

      <div className="p-glass" style={{ display: "grid", gridTemplateColumns: "72px minmax(0,1fr)", rowGap: 6, fontSize: 12 }}>
        <span className="p-muted">아이디</span>
        <span className="p-mono">{kind === "student" ? nextIds.student : nextIds.teacher}</span>
        <span className="p-muted">비밀번호</span>
        <span>생년월일 6자리 · 다섯 번 틀리면 잠기고 선생님이 풉니다</span>
      </div>

      {!state.ok && state.message && <p className="p-alert" role="alert">{state.message}</p>}

      <button className="p-btn p-btn-ember" disabled={pending}>
        {pending ? "발급하는 중" : "등록하고 아이디 발급"}
      </button>
    </form>
  );
}
