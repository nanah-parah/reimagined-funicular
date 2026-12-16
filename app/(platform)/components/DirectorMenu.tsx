"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LinkPending from "./Loading";

// 원장 상단 메뉴 — 한글로(12-11 원장: 다시 한글로). 수업·학생·교재·학습지·기출·채점·보고서·서재·출결·관리.
// 기출(12-12): 학교 기출 · OMR 모의고사 · 누적 성적표. 학생에게는 없다.
// 순서와 주소는 그대로, 이름만 바꿈.
const MENU = [
  { href: "/d/my", label: "수업", ready: true },
  { href: "/d/students", label: "학생", ready: true },
  { href: "/d/textbooks", label: "교재", ready: true },
  { href: "/d/worksheets", label: "학습지", ready: true },
  { href: "/d/exams", label: "기출", ready: true },
  { href: "/d/grading", label: "채점", ready: true },
  { href: "/d/reports", label: "보고서", ready: true },
  { href: "/d/library", label: "서재", ready: true },
  { href: "/d/attendance", label: "출결", ready: true },
  { href: "/d/manage", label: "관리", ready: true },
];

// off: 원장이 이 선생님(부원장)에게 끈 메뉴(12-16). 수업은 끄지 않는다.
export default function DirectorMenu({ off = [] }: { off?: string[] }) {
  const path = usePathname();
  const menu = MENU.filter((m) => !off.includes(m.href.slice(3)));
  return (
    <nav aria-label="원장 메뉴" className="p-menu">
      {menu.map((m) =>
        m.ready ? (
          <Link key={m.href} href={m.href} aria-current={path.startsWith(m.href) ? "page" : undefined}>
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
