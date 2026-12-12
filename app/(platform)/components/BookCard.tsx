import Link from "next/link";
import type { ReactNode } from "react";
import type { ShelfBook } from "@/lib/platform/bookShelf";
import { spineName, spineTone } from "@/lib/platform/bookSpine";

// 교재 카드 한 장: 책등 · 과정 · 이름 · 진행 · 이어서 쪽 · 채점하기를 한 덩어리로(원장 12-13).
// 오늘(내 자리)과 교재 메뉴가 이 부품 하나를 같이 쓴다. 교재 메뉴는 아래에 그 책 숙제를 덧붙인다.
export function BookCard({ book: b, children }: { book: ShelfBook; children?: ReactNode }) {
  const name = spineName(b.title);
  const pct = b.total ? Math.min(100, (b.done / b.total) * 100) : 0;
  const where = b.done ? (b.resume ? `이어서 · ${b.resume}쪽` : "이어서") : "처음부터";
  return (
    <article className="bk">
      <span className="s-spine" aria-hidden="true" data-tone={spineTone(b.title)} data-ko={/[가-힣]/.test(name) ? "" : undefined}>{name}</span>
      <Link href={`/s/b/${b.id}`} className="bk-head">
        <span className="bk-sub">{[b.subject, b.round > 1 ? `${b.round}회독` : ""].filter(Boolean).join(" · ")}</span>
        <b>{b.title}</b>
      </Link>
      <span className="bk-prog" aria-label={`푼 문항 ${b.done} / ${b.total}`}>
        <i><i style={{ width: `${pct}%` }} /></i>
        <span>{b.done} / {b.total}</span>
      </span>
      <Link href={`/s/b/${b.id}`} className="bk-go">
        <span>{where}</span>
        <b>채점하기 →</b>
      </Link>
      {children && <div className="bk-more">{children}</div>}
    </article>
  );
}

export function BookCardEmpty() {
  return (
    <div className="bk bk-empty">
      <b>출제된 교재 없음</b>
      <span>선생님이 교재를 내면 이 자리에 놓입니다.</span>
    </div>
  );
}
