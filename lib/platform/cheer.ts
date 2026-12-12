// 고양이 응원 — 언제 나오는지만 정하는 순수 함수. (원장 승인 12-11)
//
// 들어올 때 나오는 것: 생일 › 시험기간 › 일요일 › 등원. 겹치면 앞의 것 하나만, 하루 한 번.
// 한 일을 끝냈을 때 나오는 것: 숙제 다 냄 · 오답 다시 맞힘. 들어올 때와 따로, 종류마다 하루 한 번.
// 정규 수업이 월수금 · 화목토라 연속 출석은 쓰지 않는다.
import { parseSchedule, weekday } from "./attendance";

export type CheerMoment = "done" | "fix" | "come" | "sun" | "exam" | "bday";
export type EnterMoment = Extract<CheerMoment, "come" | "sun" | "exam" | "bday">;

export type ExamPeriod = {
  school: string;
  grades: string[]; // 비어 있으면 그 학교 모든 학년
  term: string; // "2학기 기말"
  starts: string; // "2026-12-15"
  ends: string;
  lead_days: number; // 시험 며칠 전부터 응원할지
};

const DAY = 86400000;
const toMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromMs(toMs(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);

// 학교 이름 비교: 빈칸과 '등학교'·'학교' 꼬리를 떼고 본다. "솔내고" = "솔내 고등학교"
export const sameSchool = (a: string, b: string) => {
  const n = (s: string) => s.replace(/\s+/g, "").replace(/등학교$/, "").replace(/학교$/, "");
  return n(a) !== "" && n(a) === n(b);
};

// 생년월일 6자리(YYMMDD) → 그 해의 생일 "YYYY-MM-DD". 2월 29일은 평년엔 2월 28일.
export function birthdayIn(birth6: string, year: number): string | null {
  if (!/^\d{6}$/.test(birth6)) return null;
  const mm = Number(birth6.slice(2, 4));
  let dd = Number(birth6.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (mm === 2 && dd === 29 && !leap) dd = 28;
  const last = new Date(Date.UTC(year, mm, 0)).getUTCDate();
  if (dd > last) return null;
  return `${year}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

// 생일을 축하할 날: 생일이 수업 날이면 그날, 아니면 생일 바로 앞의 수업 날(원장 12-11).
// 반 수업 요일을 모르면 생일 그날.
export function birthdayCheerDay(birthday: string, schedule: string): string {
  const days = parseSchedule(schedule).days;
  if (days.length === 0) return birthday;
  for (let i = 0; i < 7; i++) {
    const d = addDays(birthday, -i);
    if (days.includes(weekday(d))) return d;
  }
  return birthday;
}

// 오늘이 축하하는 날인가. 1월 초 생일을 지난해 12월 수업 날에 미리 축하하는 경우도 본다.
export function isBirthdayCheer(today: string, birth6: string, schedule: string): { yes: boolean; birthday?: string } {
  const y = Number(today.slice(0, 4));
  for (const year of [y, y + 1]) {
    const b = birthdayIn(birth6, year);
    if (b && birthdayCheerDay(b, schedule) === today) return { yes: true, birthday: b };
  }
  return { yes: false };
}

// 오늘 응원이 걸린 시험(시작 lead_days 전부터 끝날 때까지). 여럿이면 가장 가까운 시험.
export function examFor(today: string, school: string, grade: string, periods: ExamPeriod[]): ExamPeriod | null {
  const hits = periods.filter(
    (p) =>
      sameSchool(p.school, school) &&
      (p.grades.length === 0 || p.grades.includes(grade)) &&
      today >= addDays(p.starts, -Math.max(0, p.lead_days)) &&
      today <= p.ends
  );
  hits.sort((a, b) => a.starts.localeCompare(b.starts));
  return hits[0] ?? null;
}

// 시험까지 남은 날 글: "D-4", 시험 중이면 "시험 중"
export const examCountdown = (today: string, p: Pick<ExamPeriod, "starts" | "ends">) =>
  today >= p.starts ? "시험 중" : `D-${daysBetween(today, p.starts)}`;

export type EnterInput = {
  today: string; // 한국 날짜
  birth: string; // YYMMDD, 모르면 ""
  schedule: string; // 반 수업 시간 글
  school: string;
  grade: string;
  exams: ExamPeriod[];
  cameIn: boolean; // 오늘 등원 기록이 있는가
};

// 들어올 때 나올 것 하나와, 고양이 이름 옆에 붙일 짧은 글
export function enterMoment(x: EnterInput): { moment: EnterMoment; note: string } | null {
  const b = x.birth ? isBirthdayCheer(x.today, x.birth, x.schedule) : { yes: false };
  if (b.yes && b.birthday) {
    const md = `${Number(b.birthday.slice(5, 7))}.${Number(b.birthday.slice(8, 10))}`;
    return { moment: "bday", note: b.birthday === x.today ? "생일" : `생일 ${md} · 미리 축하` };
  }
  const e = x.school ? examFor(x.today, x.school, x.grade, x.exams) : null;
  if (e) return { moment: "exam", note: `${e.term} ${examCountdown(x.today, e)}` };
  if (weekday(x.today) === 0) return { moment: "sun", note: "" };
  if (x.cameIn) return { moment: "come", note: "" };
  return null;
}

// 고양이 고르기: 다섯 중 무작위, 바로 전 고양이는 건너뛴다
export const CAT_KEYS = ["aki", "dongki", "lucky", "zenki", "jaki"] as const;
export type CatKey = (typeof CAT_KEYS)[number];
export function pickCat(last: string | null, r: number): CatKey {
  const pool = CAT_KEYS.filter((k) => k !== last);
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))];
}

// 시험 이름 — 관리 › 시험기간 에서 고르는 것
export const TERMS = ["1학기 중간", "1학기 기말", "2학기 중간", "2학기 기말"];

// 달 띠 한 줄: 그 달의 날마다 "x"(시험 날) · "l"(응원 시작한 날부터 시험 전날) · ""
export function monthMarks(month: string, p: Pick<ExamPeriod, "starts" | "ends" | "lead_days">): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = addDays(p.starts, -Math.max(0, p.lead_days));
  return Array.from({ length: n }, (_, i) => {
    const d = `${month}-${String(i + 1).padStart(2, "0")}`;
    return d >= p.starts && d <= p.ends ? "x" : d >= from && d < p.starts ? "l" : "";
  });
}
