"use client";

import { useLinkStatus } from "next/link";

// 메뉴를 누른 뒤 화면이 올 때까지 맨 위에 도는 가는 줄. <Link> 안에 둔다.
// 경로별 loading.tsx 는 쓰지 않는다: Next 16.2 운영 빌드에서 Suspense 경계가 있으면 서버 액션·새로 고침 뒤
// 새 화면이 절반쯤 반영되지 않았다(vercel/next.js#99028, 원장 12-12 '채점하는 중' 멈춤·해설 안 열림).
export default function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="p-loading p-loading-top" role="status" aria-live="polite">
      <span className="p-loading-bar" />
      <span className="sr-only">불러오는 중</span>
    </span>
  ) : null;
}
