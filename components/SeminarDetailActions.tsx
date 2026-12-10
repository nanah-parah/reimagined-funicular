"use client";

import Link from "next/link";
import { deleteSeminarResponse } from "@/app/(site)/admin/seminar/actions";

export default function SeminarDetailActions({ id }: { id: string }) {
  return (
    <div className="detail-bar no-print">
      <Link href="/admin/seminar" className="back-link">
        ← 목록으로
      </Link>
      <div className="detail-bar-right">
        <button type="button" className="ghost-btn" onClick={() => window.print()}>
          인쇄 / PDF 저장
        </button>
        <form
          action={deleteSeminarResponse}
          onSubmit={(e) => {
            if (!confirm("이 응답을 삭제할까요? 되돌릴 수 없습니다.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="danger-btn">
            삭제
          </button>
        </form>
      </div>
    </div>
  );
}
