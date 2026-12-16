// 학원 등록일(원장 요청 12-16). student_details.enrolled_on 이 있으면 그 날, 없으면 계정을 만든 날(KST).
// 앱보다 먼저 다니던 학생은 정보 수정에서 실제 등록일로 고친다.
import { kstDay } from "./ledger";

export function enrolledDay(enrolledOn: string | null | undefined, createdAt: string | null | undefined): string {
  if (enrolledOn && /^\d{4}-\d{2}-\d{2}$/.test(enrolledOn)) return enrolledOn;
  return createdAt ? kstDay(createdAt) : "";
}

// 화면에 보일 꼴: 2026.03.02
export const dotDay = (d: string) => (d ? d.replaceAll("-", ".") : "");
