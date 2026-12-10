// 반 규칙. 순수 함수만 둔다(테스트 대상).
import type { Role } from "./accounts";

// 반을 맡을 수 있는 역할 — 원장·부원장도 수업한다(원장 확인 12-10).
export const TEACHING_ROLES: Role[] = ["director", "vice", "teacher"];

export function canTeach(role: Role): boolean {
  return TEACHING_ROLES.includes(role);
}

export const DEFAULT_CAPACITY = 4;

// 자리: "3 / 4", 찼는지
export function seats(count: number, capacity: number): { label: string; full: boolean } {
  const cap = capacity > 0 ? capacity : DEFAULT_CAPACITY;
  return { label: `${count} / ${cap}`, full: count >= cap };
}

// 학생 한 명을 이 반에 넣을 수 있는가. 이미 이 반이면 자리를 더 쓰지 않는다.
export function canSeat(
  student: { classId: string | null },
  target: { id: string; count: number; capacity: number }
): { ok: true } | { ok: false; reason: string } {
  if (student.classId === target.id) return { ok: false, reason: "이미 이 반입니다." };
  if (seats(target.count, target.capacity).full) return { ok: false, reason: "자리가 찼습니다. 정원을 늘리거나 다른 반에 넣어 주세요." };
  return { ok: true };
}

// 이 사람이 이 반의 기록을 보는가 — 담당이거나 함께 보는 선생님
export function seesClass(meId: string, c: { teacher_id: string | null; co_teacher_id: string | null }): boolean {
  return c.teacher_id === meId || c.co_teacher_id === meId;
}
