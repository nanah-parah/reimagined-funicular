import Link from "next/link";
import { getMe } from "@/lib/platform/session";

// 관리의 왼쪽 메뉴 — 원생 · 선생님 · 반 편성 · 시험기간 · 진단 · 권한 · 활동 기록 (12-11 원장: 학원 일의 말로)
// 진단(학습성향 사전 진단, 12-16)과 성향(학생 사주, 12-16)은 원장만 본다 → 부원장에게는 칸 자체가 없다.
export type ManageTab = "students" | "teachers" | "classes" | "exams" | "diagnosis" | "saju" | "roles" | "log";

export default async function ManageSide({ current, counts = {} }: { current: ManageTab; counts?: Partial<Record<ManageTab, number>> }) {
  const me = await getMe();
  const items: [ManageTab, string, string][] = [
    ["students", "원생", "/d/manage"],
    ["teachers", "선생님", "/d/manage?tab=teachers"],
    ["classes", "반 편성", "/d/manage/classes"],
    ["exams", "시험기간", "/d/manage/exams"],
    ...(me?.role === "director"
      ? ([
          ["diagnosis", "학습성향 진단", "/d/manage/diagnosis"],
          ["saju", "성향", "/d/manage/saju"],
        ] as [ManageTab, string, string][])
      : []),
    ["roles", "권한", "/d/manage?tab=roles"],
    ["log", "활동 기록", "/d/manage?tab=log"],
  ];
  return (
    <nav aria-label="관리 메뉴" className="p-side">
      {items.map(([k, label, href]) => (
        <Link key={k} href={href} aria-current={current === k ? "true" : undefined}>
          {label}
          {counts[k] !== undefined && <span style={{ fontSize: 12 }}>{counts[k]}</span>}
        </Link>
      ))}
    </nav>
  );
}
