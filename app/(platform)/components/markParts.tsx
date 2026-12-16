"use client";

import { useState } from "react";

// 출결 창 두 개(한 학생 · 반)가 함께 쓰는 조각
export const nowHm = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());

export const dayKo = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
};

// 시각 칸: 창을 연 순간의 지금으로 채우고, 손대지 않으면 서버가 누른 순간으로 적는다
export function useTime() {
  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);
  return {
    value,
    touched,
    set: (v: string) => { setValue(v); setTouched(true); },
    reset: (v: string) => { setValue(v); setTouched(false); },
  };
}

export function DlgHead({ title, close }: { title: string; close: () => void }) {
  return (
    <div className="p-dlg-h">
      <h3>{title}</h3>
      <button type="button" className="p-dlg-x" onClick={close} aria-label="닫기">×</button>
    </div>
  );
}

// 끄면 이번 한 번만 문자를 쌓지 않는다. 앞의 0 은 '창에서 물었다'는 표시(체크가 없으면 0 만 간다)
export function SmsCheck({ word }: { word: string }) {
  return (
    <label className="p-dlg-sms">
      <input type="hidden" name="sms" value="0" />
      <input type="checkbox" name="sms" value="1" defaultChecked />
      학부모에게 {word} 문자
    </label>
  );
}
