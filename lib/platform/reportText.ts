// 보고서 본문 문단 — 빈 줄로 나눈다. 서버·화면 어디서나 쓰는 순수 함수.
export const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
