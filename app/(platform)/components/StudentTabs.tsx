"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LinkPending from "./Loading";

// 학생 아래 메뉴. 아직 짓지 않은 탭은 글자만 두고 누를 수 없게 한다.
const TABS = [
  { href: "/s", label: "오늘", ready: true },
  { href: "/s/books", label: "교재", ready: true },
  { href: "/s/rebuild", label: "오답", ready: true },
  { href: "/s/library", label: "서재", ready: true },
  { href: "/s/record", label: "기록", ready: true },
];

export default function StudentTabs() {
  const path = usePathname();
  return (
    <nav aria-label="학생 메뉴" className="p-tabs">
      {TABS.map((t) =>
        t.ready ? (
          <Link key={t.href} href={t.href} aria-current={(t.href === "/s" ? path === "/s" : path.startsWith(t.href) || (t.href === "/s/books" && path.startsWith("/s/b/"))) ? "page" : undefined}>
            {t.label}
            <LinkPending />
          </Link>
        ) : (
          <span key={t.href} title="준비 중">
            {t.label}
          </span>
        )
      )}
    </nav>
  );
}
