"use client";

import { useRef, useState } from "react";
import { markAction } from "../d/attendance/actions";
import { DlgHead, SmsCheck, nowHm, useTime, dayKo } from "./markParts";

// 한 학생 등원·하원 창(매쓰플랫 흐름, 원장 12-16). 버튼을 누르면 창이 뜨고
// 날짜 · 시각(창을 연 순간, 고칠 수 있음) · 학부모 문자 체크 · 등원하기.
export default function StudentMark({ student, name, act, day, isToday, start, back, sms, className = "p-att-btn" }: {
  student: string; name: string; act: "in" | "out"; day: string; isToday: boolean; start: string | null; back: string; sms: boolean; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTime();
  const [busy, setBusy] = useState(false);
  const word = act === "in" ? "등원" : "하원";
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          t.reset(isToday ? nowHm() : start ?? "");
          setBusy(false);
          ref.current?.showModal();
          requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[data-focus]")?.focus());
        }}
      >
        {word}
      </button>
      <dialog ref={ref} className="p-dlg" aria-label={`${name} 학생 ${word}`}>
        <form action={markAction} onSubmit={() => setBusy(true)}>
          <DlgHead title={`${name} 학생 ${word}`} close={() => ref.current?.close()} />
          <input type="hidden" name="student" value={student} />
          <input type="hidden" name="day" value={day} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="act" value={act} />
          {start ? <input type="hidden" name="start" value={start} /> : null}
          {t.touched ? <input type="hidden" name="time" value={t.value} /> : null}
          <dl className="p-dlg-dl">
            <dt>{word} 날짜</dt>
            <dd>{dayKo(day)}</dd>
            <dt>{word} 시각</dt>
            <dd><input type="time" value={t.value} onChange={(e) => t.set(e.target.value)} aria-label={`${word} 시각`} required={!isToday} /></dd>
          </dl>
          {isToday && sms ? <SmsCheck word={word} /> : null}
          <button className="p-btn p-dlg-go" data-focus="" disabled={busy} aria-busy={busy || undefined}>{word}하기</button>
        </form>
      </dialog>
    </>
  );
}
