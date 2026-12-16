// 학생 학년은 초4부터 고3까지 고른다(원장 12-16). 학교는 따로 적는다.
export const GRADES = ["초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3"] as const;

const isGrade = (v: string) => (GRADES as readonly string[]).includes(v);

// 예전에 '고1 · 만수고'처럼 한 칸에 적힌 글을 학년과 학교로 나눈다.
// 학년 꼴이 아니면 손대지 않는다(정보 수정 창에서 그 글을 그대로 보여 준다).
export function splitGrade(grade: string, school: string): { grade: string; school: string } {
  const g = grade.trim();
  const m = g.match(/^(초|중|고)\s*([1-6])\s*(?:학년)?\s*[·,/]?\s*(.*)$/);
  if (!m) return { grade: g, school: school.trim() };
  const head = `${m[1]}${m[2]}`;
  if (!isGrade(head)) return { grade: g, school: school.trim() };
  return { grade: head, school: school.trim() || m[3].trim() };
}

// 폼에서 온 학년: 목록에 있는 것, 빈 값, 또는 정보 수정 창이 그대로 돌려준 옛 글(keep)만 받는다.
export function pickGrade(v: string, keep = ""): string | null {
  const g = v.trim();
  if (!g || isGrade(g) || (keep && g === keep.trim())) return g;
  return null;
}
