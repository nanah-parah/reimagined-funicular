"use client";

import { useEffect, useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

// 학습지 만들기의 고르는 칸. 고를 때마다 주소를 바꿔 오른쪽 미리보기를 바로 다시 그린다.
// 미리보기 버튼은 없다. 고르는 칸(체크·라디오·목록)은 곧바로, 글 칸은 손을 멈춘 뒤 잠깐 있다가.
const PICK_MS = 150;
const TYPE_MS = 700;

export default function LiveBuilder({
  action,
  mast,
  preview,
  children,
}: {
  action: string;
  mast: Record<string, string>;
  preview: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, start] = useTransition();

  const go = (submitter?: HTMLElement | null) => {
    const el = form.current;
    if (!el) return;
    const data = new FormData(el, submitter && submitter instanceof HTMLButtonElement ? submitter : undefined);
    const qs = new URLSearchParams();
    for (const [k, v] of data) if (typeof v === "string") qs.append(k, v);
    start(() => router.replace(`${action}?${qs.toString()}`, { scroll: false }));
  };

  const later = (ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(), ms);
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // 머리 문안은 서버가 문항 수에 맞춰 다시 쓴다. 지금 손대고 있는 칸만 빼고 새 값으로 맞춘다.
  useEffect(() => {
    const el = form.current;
    if (!el) return;
    for (const [k, v] of Object.entries(mast)) {
      const input = el.elements.namedItem(k);
      if (input instanceof HTMLInputElement && input !== document.activeElement && input.value !== v) input.value = v;
    }
  }, [mast]);

  return (
    <div className="ws-desk" data-pending={pending ? "" : undefined}>
      <form
        ref={form}
        method="get"
        action={action}
        className="ws-build"
        onChange={(e) => {
          const t = e.target as unknown as HTMLInputElement;
          if (t.type === "text" || t.type === "number" || t.tagName === "TEXTAREA") return later(TYPE_MS);
          later(PICK_MS);
        }}
        onInput={(e) => {
          const t = e.target as unknown as HTMLInputElement;
          if (t.type === "text" || t.type === "number") later(TYPE_MS);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (timer.current) clearTimeout(timer.current);
          go((e.nativeEvent as SubmitEvent).submitter);
        }}
      >
        {children}
      </form>
      <div className="ws-side">
        <p className="ws-live" aria-live="polite">
          {pending ? "미리보기를 다시 그리는 중" : "고르는 대로 바로 바뀝니다"}
        </p>
        {preview}
      </div>
    </div>
  );
}
