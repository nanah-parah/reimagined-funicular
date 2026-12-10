"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 원장 상단 메뉴 — 영어 한 낱말로(12-10 원장): Class·Students·Books·Worksheets·Grading·Report·Library·Attendance·Admin.
// 순서와 주소는 그대로, 이름만 바꿈. 화면 안 제목은 한글.
const MENU = [
  { href: "/d/my", label: "Class", ready: true },
  { href: "/d/students", label: "Students", ready: false },
  { href: "/d/textbooks", label: "Books", ready: true },
  { href: "/d/worksheets", label: "Worksheets", ready: true },
  { href: "/d/grading", label: "Grading", ready: true },
  { href: "/d/reports", label: "Report", ready: true },
  { href: "/d/library", label: "Library", ready: true },
  { href: "/d/attendance", label: "Attendance", ready: false },
  { href: "/d/manage", label: "Admin", ready: true },
];

export default function DirectorMenu() {
  const path = usePathname();
  return (
    <nav aria-label="원장 메뉴" className="p-menu">
      {MENU.map((m) =>
        m.ready ? (
          <Link key={m.href} href={m.href} aria-current={path.startsWith(m.href) ? "page" : undefined}>
            {m.label}
          </Link>
        ) : (
          <span key={m.href} title="준비 중">
            {m.label}
          </span>
        )
      )}
    </nav>
  );
}
