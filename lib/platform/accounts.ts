// 학원 발급 아이디와 첫 비밀번호 규칙. 순수 함수만 둔다(테스트 대상).

export type Role = "director" | "vice" | "teacher" | "student";
export type Status = "active" | "paused" | "left";

export const MAX_FAILED_ATTEMPTS = 5;

// 학생·강사 계정의 내부 이메일. 메일은 보내지 않는다 — Supabase Auth가 이메일 칸을 요구해서 쓰는 주소.
export const ACCOUNT_EMAIL_DOMAIN = "id.parah-app.vercel.app";

export function accountEmail(loginId: string): string {
  return `${loginId}@${ACCOUNT_EMAIL_DOMAIN}`;
}

export const ROLE_LABEL: Record<Role, string> = {
  director: "원장",
  vice: "부원장",
  teacher: "강사",
  student: "학생",
};

export const STATUS_LABEL: Record<Status, string> = {
  active: "사용 중",
  paused: "휴원 · 기록 보존",
  left: "퇴원",
};

// 상태 이름 — 강사·부원장은 퇴원 대신 퇴사.
export function statusLabel(status: Status, role: Role): string {
  return status === "left" && role !== "student" ? "퇴사" : STATUS_LABEL[status];
}

// 완전히 지우기 전 확인: 이름을 그대로 다시 쳐야 한다(앞뒤·가운데 빈칸은 무시).
export function sameName(typed: string, name: string): boolean {
  const n = (v: string) => v.replace(/\s+/g, "");
  return n(typed) !== "" && n(typed) === n(name);
}

// 아이디 입력 정리: 앞뒤 공백 제거, 소문자. 번호만 쳐도("301") parah301 로 받는다.
// 예전 꼴(parah-2601, parah-t01)은 그대로 받는다. 새 꼴에 하이픈을 넣어 쳐도(parah-301) 받는다.
export function normalizeLoginId(raw: string): string {
  const v = raw.trim().toLowerCase();
  if (v.includes("@")) return v; // 원장 이메일 로그인
  if (/^\d{3,4}$/.test(v)) return `${LOGIN_PREFIX}${v}`;
  if (/^parah-\d{3}$/.test(v)) return v.replace("-", "");
  if (/^t\d{2}$/.test(v)) return `parah-${v}`; // 예전 선생님 꼴
  return v;
}

// 예전 꼴로 한 번 더 찾을 아이디. 번호 네 자리만 친 예전 학생(2601 → parah2601 이 없으면 parah-2601).
export function oldLoginId(loginId: string): string | null {
  const m = /^parah(\d{4})$/.exec(loginId);
  return m ? `parah-${m[1]}` : null;
}

// 생년월일 6자리(YYMMDD) — 달과 날까지 확인한다.
export function isBirth6(v: string): boolean {
  if (!/^\d{6}$/.test(v)) return false;
  const mm = Number(v.slice(2, 4));
  const dd = Number(v.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1) return false;
  const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mm - 1];
  return dd <= days;
}

// 다음 아이디(원장 결정 12-16). 하이픈 없이 parah + 번호. 선생님(강사·부원장)은 101부터, 학생은 301부터.
// 번호대만 보고도 갈린다: 1·2백대는 선생님, 3백대부터는 학생. 학생이 999를 넘으면 parah1000 으로 이어진다.
// 이미 쓰인 아이디 중 그 번호대의 가장 큰 번호 + 1. 예전 꼴(parah-2601, parah-t01)은 세지 않는다.
export const LOGIN_PREFIX = "parah";
const RANGE = { teacher: { from: 101, to: 299 }, student: { from: 301, to: Infinity } } as const;
export function nextLoginId(kind: "student" | "teacher", existing: string[]): string {
  const { from, to } = RANGE[kind];
  let max = from - 1;
  for (const id of existing) {
    const m = /^parah(\d+)$/.exec(id);
    if (!m) continue;
    const n = Number(m[1]);
    if (n >= from && n <= to) max = Math.max(max, n);
  }
  return `${LOGIN_PREFIX}${max + 1}`;
}

// 로그인 실패를 한 번 더 셌을 때의 상태.
export function afterFailure(failed: number): { failed: number; lock: boolean } {
  const next = failed + 1;
  return { failed: next, lock: next >= MAX_FAILED_ATTEMPTS };
}

export function homeFor(role: Role): string {
  if (role === "student") return "/s";
  if (role === "teacher") return "/t";
  return "/d";
}

// 받침에 맞는 조사. "을(를)" 같은 괄호 표기를 쓰지 않기 위해.
// pair: ["을","를"] · ["이","가"] · ["은","는"] · ["으로","로"]
export function josa(word: string, pair: [string, string]): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return word + pair[1];
  const jong = code % 28;
  if (pair[0] === "으로") return word + (jong === 0 || jong === 8 ? "로" : "으로");
  return word + (jong === 0 ? pair[1] : pair[0]);
}
