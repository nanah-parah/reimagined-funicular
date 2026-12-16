// 학부모 출결 문자 — 여기는 순수 함수만(문안·번호·바이트). 보내는 일은 attendanceSms.ts.
// 원장 원칙(12-16): 자동으로 나가는 문자는 출결뿐이고, 꾸밈 없는 사실 한 줄이다.
// 숙제·성적표는 앱이 문자를 쓰지 않는다. 원장이 직접 쓰고 직접 보낸다.

import { kstTime } from "./attendance";

export type SmsKind = "in" | "out";
export const KIND_LABEL: Record<SmsKind, string> = { in: "등원", out: "하원" };

// 문자 머리. 학부모님 휴대폰에서 어느 학원인지 한눈에 보이게
export const SMS_HEAD = "[parah maths]"; // 원장 선택(12-16)

// "[parah maths] 김가원 학생이 18:02에 등원했습니다." (원장 선택 12-16, 합니다체 사실 한 줄)
export function attendanceText(name: string, kind: SmsKind, iso: string): string {
  return `${SMS_HEAD} ${name.trim()} 학생이 ${kstTime(iso)}에 ${KIND_LABEL[kind]}했습니다.`;
}

// 010-1234-5678, 010 1234 5678, +82 10-1234-5678 → 01012345678. 휴대폰 번호가 아니면 null
export function mobileOf(raw: string): string | null {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("82")) d = `0${d.slice(2)}`;
  return /^01[016789]\d{7,8}$/.test(d) ? d : null;
}

// 화면에 보일 때는 가운데를 가린다: 010-****-5678
export const maskPhone = (d: string) => (d.length >= 10 ? `${d.slice(0, 3)}-****-${d.slice(-4)}` : d);
// 보기 좋게: 010-1234-5678
export const prettyPhone = (d: string) => (d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d);

// 단문(SMS)은 90바이트까지. 한글은 2바이트로 센다(EUC-KR). 넘으면 장문(LMS)으로 값이 오른다.
export const smsBytes = (t: string) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x7f ? 2 : 1), 0);
