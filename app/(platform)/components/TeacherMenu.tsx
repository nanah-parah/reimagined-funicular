"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// 강사 상단 메뉴 — 내 반 · 학습지 · 채점 · 서재 · 출결. 강사는 담당 반 학생 것만 본다.
const MENU = [
  { href: "/t", label: "Class", ready: true },
  { href: "/t/students", label: "Students", ready: true },
  { href: "/t/worksheets", label: "Worksheets", ready: true },
  { href: "/t/grading", label: "Grading", ready: true },
  { href: "/t/library", label: "Library", ready: true },
  { href: "/t/attendance", label: "Attendance", ready: false },
];

export default function TeacherMenu() {
  const path = usePathname();
  const on = (href: string) => (href === "/t" ? path === "/t" : path.startsWith(href));
  return (
    <nav aria-label="강사 메뉴" className="p-menu">
      {MENU.map((m) =>
        m.ready ? (
          <Link key={m.href} href={m.href} aria-current={on(m.href) ? "page" : undefined}>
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
