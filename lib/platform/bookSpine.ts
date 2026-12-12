// 교재 카드 왼쪽 책등 글자(원장 12-13, 세로선 대신 3안). 영문 이름이 있으면 그것, 없으면 책 이름 그대로.
const KNOWN: Record<string, string> = {
  "올림포스 유형편": "OLYMPOS",
  올림포스: "OLYMPOS",
  마플시너지: "MAPL SYNERGY",
  "파라 쌍둥이": "PARAH TWIN",
};

export function spineName(title: string): string {
  const t = title.trim();
  if (KNOWN[t]) return KNOWN[t];
  const latin = t.match(/^[A-Za-z][A-Za-z0-9 .&-]*/);
  return latin ? latin[0].trim().toUpperCase() : t;
}

// 책등 명도(원장 12-13 '모노톤으로 책등 색을 다르게, 모든 책등이 한 톤으로 흐르게'): 먹색 한 계열에서 명도만.
// 시리즈마다 한 칸 고정. 0 가장 옅음 … 6 가장 짙음. 카드는 이 순서로 놓아 서가가 한 줄 그러데이션이 된다.
const TONE: Record<string, number> = { OLYMPOS: 0, RADIX: 1, "MAPL SYNERGY": 2, ELICIT: 3, OPUS: 4, "PARAH TWIN": 5 };
export function spineTone(title: string): number {
  return TONE[spineName(title)] ?? 6;
}
