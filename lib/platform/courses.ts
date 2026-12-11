// 과정 — 교재와 유형 체계를 나누는 첫 축(12-11 원장 승인).
// 고르는 순서: 학교급 → 과정 → 출처. 중등은 학년·학기, 고등은 2022 개정 과목.
// 책(textbooks.subject)과 유형(types.course)에 이 이름 그대로 하나씩 붙는다.

export type School = "중" | "고";
export type Course = { name: string; school: School };

export const COURSES: Course[] = [
  { name: "중1-1", school: "중" },
  { name: "중1-2", school: "중" },
  { name: "중2-1", school: "중" },
  { name: "중2-2", school: "중" },
  { name: "중3-1", school: "중" },
  { name: "중3-2", school: "중" },
  { name: "공통수학1", school: "고" },
  { name: "공통수학2", school: "고" },
  { name: "대수", school: "고" },
  { name: "미적분Ⅰ", school: "고" },
  { name: "확률과 통계", school: "고" },
  { name: "미적분Ⅱ", school: "고" },
  { name: "기하", school: "고" },
];

export const SCHOOL_LABEL: Record<School, string> = { 중: "중등", 고: "고등" };
export const DEFAULT_COURSE = "공통수학1";

export const schoolOf = (course: string): School | null => COURSES.find((c) => c.name === course)?.school ?? null;
export const isCourse = (s: string) => COURSES.some((c) => c.name === s);

// 목록에 없는 이름(옛 자료)은 맨 뒤로, 나머지는 위 순서대로
export function courseOrder(a: string, b: string) {
  const i = (s: string) => {
    const k = COURSES.findIndex((c) => c.name === s);
    return k < 0 ? COURSES.length : k;
  };
  return i(a) - i(b) || a.localeCompare(b);
}

// 주소의 course 값 → 그 과정. 없거나 모르는 이름이면 자료가 있는 첫 과정, 그것도 없으면 공통수학1.
export function pickCourse(asked: string | undefined, have: Iterable<string>): string {
  if (asked && isCourse(asked)) return asked;
  const list = [...have].sort(courseOrder);
  return list[0] ?? DEFAULT_COURSE;
}
