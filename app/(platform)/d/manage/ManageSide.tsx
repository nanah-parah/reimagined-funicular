import Link from "next/link";

// 관리의 왼쪽 메뉴 — 원생 · 선생님 · 반 편성 · 시험기간 · 권한 · 활동 기록 (12-11 원장: 학원 일의 말로)
export type ManageTab = "students" | "teachers" | "classes" | "exams" | "roles" | "log";

export default function ManageSide({ current, counts = {} }: { current: ManageTab; counts?: Partial<Record<ManageTab, number>> }) {
  const items: [ManageTab, string, string][] = [
    ["students", "원생", "/d/manage"],
    ["teachers", "선생님", "/d/manage?tab=teachers"],
    ["classes", "반 편성", "/d/manage/classes"],
    ["exams", "시험기간", "/d/manage/exams"],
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
