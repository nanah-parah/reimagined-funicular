import Link from "next/link";

// 관리의 왼쪽 메뉴 — 사람 · 권한 · 반 · 기록
export default function ManageSide({ current, people, classes }: { current: "people" | "classes"; people?: number; classes?: number }) {
  return (
    <nav aria-label="관리 메뉴" className="p-side">
      <Link href="/d/manage#people" aria-current={current === "people" ? "true" : undefined}>
        사람{people !== undefined && <span style={{ fontSize: 12 }}>{people}</span>}
      </Link>
      <Link href="/d/manage#roles">권한</Link>
      <Link href="/d/manage/classes" aria-current={current === "classes" ? "true" : undefined}>
        반{classes !== undefined && <span style={{ fontSize: 12 }}>{classes}</span>}
      </Link>
      <Link href="/d/manage#log">기록</Link>
    </nav>
  );
}
