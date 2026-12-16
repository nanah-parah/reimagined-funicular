"use client";

import { useState } from "react";
import { MENU_LABEL, MENUS_FOR, type StaffRole } from "@/lib/platform/menus";

// 선생님의 역할(강사·부원장)과 쓸 수 있는 메뉴(원장 요청 12-16). 새로 등록과 정보 수정에 함께 쓴다.
// 체크한 메뉴만 쓴다. 수업은 첫 화면이라 언제나 켜져 있다. 교재·보고서·관리는 부원장 화면에만 있다.
// off 가 null 이면 메뉴 칸(menu_off SQL)이 아직 없다 — 역할만 고른다.
export default function StaffAccess({ role: start = "teacher", off = [] }: { role?: StaffRole; off?: string[] | null }) {
  const [role, setRole] = useState<StaffRole>(start);
  return (
    <>
      <div className="p-field">
        역할
        <div role="radiogroup" aria-label="선생님 역할" className="p-seg">
          <label>
            <input type="radio" name="staffRole" value="teacher" checked={role === "teacher"} onChange={() => setRole("teacher")} />
            강사
          </label>
          <label>
            <input type="radio" name="staffRole" value="vice" checked={role === "vice"} onChange={() => setRole("vice")} />
            부원장
          </label>
        </div>
      </div>
      <p className="p-note" style={{ marginTop: -6 }}>
        {role === "vice" ? "부원장은 원장 화면을 함께 씁니다. 원생 등록과 관리를 할 수 있습니다." : "강사는 담당 반 학생만 봅니다."}
      </p>

      {off === null ? (
        <p className="p-note">메뉴 고르기는 SQL(메뉴 권한) 실행 뒤에 열립니다.</p>
      ) : (<>
      <input type="hidden" name="menusShown" value="1" />
      <div className="p-kicker">쓸 수 있는 메뉴</div>
      <div className="p-menu-picks" key={role}>
        <label className="p-check" aria-disabled="true">
          <input type="checkbox" checked disabled readOnly />
          수업
        </label>
        {MENUS_FOR[role].map((k) => (
          <label key={k} className="p-check">
            <input type="checkbox" name="menu" value={k} defaultChecked={!off.includes(k)} />
            {MENU_LABEL[k]}
          </label>
        ))}
      </div>
      <p className="p-note" style={{ marginTop: -6 }}>
        수업은 첫 화면이라 끄지 않습니다.{role === "teacher" ? " 교재·보고서·관리는 부원장에게만 있는 메뉴입니다." : ""}
      </p>
      </>)}
    </>
  );
}
