// 선생님마다 쓸 수 있는 메뉴(원장 요청 12-16). 순수 함수만 둔다(테스트 대상).
// profiles.menu_off 에 끈 메뉴의 열쇠를 적는다. 비어 있으면 모두 쓴다. 원장은 언제나 모두 쓴다.
// '수업'은 첫 화면이라 끄지 않는다. 교재·보고서·관리는 부원장 화면에만 있는 메뉴다.
import type { Role } from "./accounts";

export type MenuKey = "students" | "textbooks" | "worksheets" | "exams" | "grading" | "reports" | "library" | "attendance" | "manage";

export const MENU_LABEL: Record<MenuKey, string> = {
  students: "학생",
  textbooks: "교재",
  worksheets: "학습지",
  exams: "기출",
  grading: "채점",
  reports: "보고서",
  library: "서재",
  attendance: "출결",
  manage: "관리",
};

export type StaffRole = "vice" | "teacher";
export const MENUS_FOR: Record<StaffRole, MenuKey[]> = {
  vice: ["students", "textbooks", "worksheets", "exams", "grading", "reports", "library", "attendance", "manage"],
  teacher: ["students", "worksheets", "exams", "grading", "library", "attendance"],
};

export const isStaffRole = (r: string): r is StaffRole => r === "vice" || r === "teacher";

// 이 사람이 이 메뉴를 쓸 수 있는가
export function canUseMenu(role: Role, menuOff: readonly string[], key: MenuKey): boolean {
  if (role === "director") return true;
  if (!isStaffRole(role)) return false;
  return MENUS_FOR[role].includes(key) && !menuOff.includes(key);
}

// 화면에서 체크한 메뉴 → 저장할 끈 메뉴(그 역할의 메뉴 중 체크하지 않은 것)
export function menuOffFrom(role: StaffRole, checked: readonly string[]): MenuKey[] {
  return MENUS_FOR[role].filter((k) => !checked.includes(k));
}

// 메뉴가 꺼진 화면에 들어오면 보낼 곳 — 수업은 끄지 않으므로 언제나 열려 있다
export const menuHome = (role: Role) => (role === "teacher" ? "/t" : "/d/my");
