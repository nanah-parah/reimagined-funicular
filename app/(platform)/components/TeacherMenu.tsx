"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LinkPending from "./Loading";

// 강사 상단 메뉴 — 수업 · 학생 · 학습지 · 기출 · 채점 · 서재 · 출결. 강사는 담당 반 학생 것만 본다.
const MENU = [
  { href: "/t", label: "수업", ready: true },
  { href: "/t/students", label: "학생", ready: true },
  { href: "/t/worksheets", label: "학습지", ready: true },
  { href: "/t/exams", label: "기출", ready: true },
  { href: "/t/grading", label: "채점", ready: true },
  { href: "/t/library", label: "서재", ready: true },
  { href: "/t/attendance", label: "출결", ready: true },
];

// off: 원장이 이 선생님에게 끈 메뉴(12-16). 수업은 끄지 않는다.
export default function TeacherMenu({ off = [] }: { off?: string[] }) {
  const path = usePathname();
  const menu = MENU.filter((m) => !off.includes(m.href.slice(3)));
  const on = (href: string) => (href === "/t" ? path === "/t" : path.startsWith(href));
  return (
    <nav aria-label="강사 메뉴" className="p-menu">
      {menu.map((m) =>
        m.ready ? (
          <Link key={m.href} href={m.href} aria-current={on(m.href) ? "page" : undefined}>
            {m.label}
            <LinkPending />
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
