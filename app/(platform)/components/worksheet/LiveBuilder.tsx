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
  tools,
  children,
}: {
  action: string;
  mast: Record<string, string>;
  preview: ReactNode;
  tools: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, start] = useTransition();
  const side = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);

  // 미리보기 종이를 칸 폭에 맞춰 키운다.
  useEffect(() => {
    const el = side.current;
    if (!el) return;
    const fit = () => {
      // 원장 12-15: 쪽 전체가 다 보이지 않아도 되니 폭에 맞춰 크게(헤더의 조색이 잘 보이게). 높이는 칸 안에서 내려 본다.
      const frame = el.querySelector<HTMLElement>(".ws-zoomframe");
      const byW = ((frame?.clientWidth ?? el.clientWidth) - 32) / 794;
      el.style.setProperty("--ws-zoom", Math.max(0.42, Math.min(1.3, byW)).toFixed(3));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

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

  const changed = (e: { target: EventTarget }) => {
    const t = e.target as HTMLInputElement;
    if (t.type === "text" || t.type === "number" || t.tagName === "TEXTAREA") return later(TYPE_MS);
    later(PICK_MS);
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
        id="ws-builder"
        method="get"
        action={action}
        className="ws-build"
        onChange={changed}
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
      {/* 고르는 칸(머리 도구 · 미리보기 옆 팔레트)의 바뀜을 여기서 받는다 */}
      <div className="ws-side" ref={side} onChange={changed}>
        {/* 폼·나눔·팔레트 — 입력은 form="ws-builder" 로 왼쪽 폼에 속한다 */}
        <div className="ws-side-head" ref={head}>
          {tools}
          <p className="ws-live" aria-live="polite">
            {pending ? "갱신 중" : ""}
          </p>
        </div>
        {preview}
      </div>
    </div>
  );
}
