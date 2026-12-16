"use client";

import { useState } from "react";

// 생년월일을 년·월·일로 고른다(원장 12-16). 서버에는 예전처럼 여섯 자리(YYMMDD)로 보낸다.
// 학생 첫 비밀번호와 생일 응원이 이 여섯 자리를 쓴다.
const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (y: number, m: number) => new Date(y || 2000, m, 0).getDate(); // 해를 안 골랐으면 윤년(29일까지)

function split(v: string): [number, number, number] {
  if (!/^\d{6}$/.test(v)) return [0, 0, 0];
  const yy = Number(v.slice(0, 2));
  const now = new Date().getFullYear() % 100;
  return [yy > now ? 1900 + yy : 2000 + yy, Number(v.slice(2, 4)), Number(v.slice(4, 6))];
}

export default function BirthPicker({
  name = "birth",
  defaultValue = "",
  required = false,
  compact = false,
  from = 1950,
}: {
  name?: string;
  defaultValue?: string;
  required?: boolean;
  compact?: boolean; // 목록 줄 안의 작은 칸
  from?: number; // 가장 이른 해
}) {
  const [d0] = useState(() => split(defaultValue));
  const [y, setY] = useState(d0[0]);
  const [m, setM] = useState(d0[1]);
  const [d, setD] = useState(d0[2]);
  const last = m ? daysIn(y, m) : 31;
  const day = d > last ? 0 : d;
  const value = y && m && day ? `${pad(y % 100)}${pad(m)}${pad(day)}` : "";
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 4 - from + 1 }, (_, i) => thisYear - 4 - i);

  return (
    <span className={compact ? "p-birth p-birth-compact" : "p-birth"}>
      <input type="hidden" name={name} value={value} />
      <select aria-label="태어난 해" value={y || ""} required={required} onChange={(e) => setY(Number(e.target.value))}>
        <option value="">년</option>
        {years.map((v) => <option key={v} value={v}>{v}년</option>)}
      </select>
      <select aria-label="태어난 달" value={m || ""} required={required} onChange={(e) => setM(Number(e.target.value))}>
        <option value="">월</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}월</option>)}
      </select>
      <select aria-label="태어난 날" value={day || ""} required={required} onChange={(e) => setD(Number(e.target.value))}>
        <option value="">일</option>
        {Array.from({ length: last }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}일</option>)}
      </select>
    </span>
  );
}
