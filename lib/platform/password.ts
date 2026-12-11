// 새 비밀번호 규칙. 첫 비밀번호(생년월일 여섯 자리)처럼 숫자 여섯 자리만으로는 정할 수 없다.
export function passwordProblem(pw: string, again: string): string {
  if (pw.length < 6) return "여섯 자 이상으로 정해 주세요.";
  if (/^\d{6}$/.test(pw)) return "숫자 여섯 자리만으로는 정할 수 없습니다. 생년월일과 겹치기 쉽습니다. 글자를 섞어 주세요.";
  if (/^(.)\1+$/.test(pw)) return "같은 글자 하나만으로는 정할 수 없습니다.";
  if (pw !== again) return "두 칸이 서로 다릅니다.";
  return "";
}
