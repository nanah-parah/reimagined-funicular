// 파라 학습지 팔레트. 차분한 일곱(calm)은 학습지 패밀리 소스(parah-palettes.tex)와 같은 값,
// 선명한 맞색(vivid)은 12-10 원장 요청으로 더한 조합 — 번호(accent)와 두 번째 낱말(moss)이 서로 맞선다.
// 12-10 원장: 느낌이 겹치는 것은 줄인다. 번호 색의 색상이 서로 다른 영역에 오도록 남기고 나머지는 hidden.
// 모든 글자색은 흰 종이 위 대비 3:1 이상(번호·낱말은 굵은 큰 글자), 본문은 언제나 먹색.
// 색은 구조에만 들어가고, 문항 본문은 어떤 팔레트에서도 먹색이다.
export type Palette = {
  id: string;
  name: string;
  note: string;
  ink: string; // 구조 — 워드마크, 큰 낱말, 굵은 경계선
  accent: string; // 문항 번호
  line: string; // 괘선
  tint: string; // 옅은 면
  moss: string; // 두 번째 목소리
  wood: string; // 손이 닿는 자리
  brass: string; // 간접광 — 계단
  steel: string; // 보조 글자
  tone?: "calm" | "vivid" | "mono";
  hidden?: boolean; // 고르는 칸에서 뺀 팔레트. 이미 만든 학습지는 그대로 그 색으로 열린다.
};

export const PALETTES: Palette[] = [
  { id: "snow", name: "눈 쌓인 별장", note: "기본. 눈 덮인 마당, 소창 무명, 스테인리스와 소나무.", ink: "#1C2620", accent: "#A84A28", line: "#A3A8A4", tint: "#E1E6E2", moss: "#556343", wood: "#7E5E43", brass: "#CDAE6E", steel: "#5C6468" },
  { id: "rain-pine", hidden: true, name: "비 온 뒤 소나무숲", note: "젖은 솔잎과 흙. 가장 푸르고 가장 조용한 쪽.", ink: "#14241B", accent: "#8E4F2C", line: "#9DA89F", tint: "#D9E3DA", moss: "#4E6B4A", wood: "#7A5B40", brass: "#C9B27A", steel: "#56645B" },
  { id: "moss-bark", hidden: true, name: "이끼와 고목", note: "오래된 나무껍질과 그 위의 이끼. 가장 따뜻한 갈색.", ink: "#2A281E", accent: "#8F5A1E", line: "#A6A390", tint: "#E2E1D2", moss: "#5A6B2E", wood: "#7C5A3A", brass: "#CDB57A", steel: "#5F5D4C" },
  { id: "leather-smoke", hidden: true, name: "가죽과 차가운 연기", note: "오래된 서재의 가죽 의자, 꺼진 벽난로의 연기.", ink: "#221A16", accent: "#8A2F2A", line: "#A29D99", tint: "#E0DEDB", moss: "#5C6660", wood: "#6E4A33", brass: "#C7A372", steel: "#5E5853" },
  { id: "steel-walnut", hidden: true, name: "스테인리스와 호두나무", note: "정제된 주방의 금속 위에 놓인 호두나무 도마.", ink: "#1B2227", accent: "#A0522D", line: "#9EA5A9", tint: "#DEE2E4", moss: "#4F6470", wood: "#7A5537", brass: "#C9AD78", steel: "#566068" },
  { id: "glass-brass", hidden: true, name: "유리블럭과 간접광", note: "유리블럭 너머로 번지는 빛. 물빛 유리와 황동.", ink: "#1A2B2C", accent: "#935E1C", line: "#9CABA9", tint: "#D8E4E2", moss: "#4C6E66", wood: "#7D6444", brass: "#D8BE80", steel: "#556664" },
  { id: "amber-rose", hidden: true, name: "호박과 장미목", note: "향수병 속 호박빛과 장미목. 가장 깊고 낮은 저음.", ink: "#2A1E21", accent: "#A3424F", line: "#ADA19A", tint: "#EAE1DA", moss: "#6B5466", wood: "#85583F", brass: "#D6B27A", steel: "#66574F" },
  { id: "dancheong", tone: "vivid", name: "뇌록과 주홍", note: "단청의 두 색. 번호는 뇌록, 두 번째 낱말은 주홍.", ink: "#17201E", accent: "#0F766A", line: "#A6AFAC", tint: "#DFECE9", moss: "#C2361B", wood: "#8A4B22", brass: "#E0A53A", steel: "#52605C" },
  { id: "pomegranate-olive", tone: "vivid", name: "석류와 올리브", note: "쪼갠 석류알과 올리브 잎. 붉은 번호에 연둣빛 낱말.", ink: "#24181A", accent: "#B3203F", line: "#ABA4A2", tint: "#EDE4E2", moss: "#6F7F12", wood: "#7D4A2E", brass: "#D8B23C", steel: "#5E5654" },
  { id: "cobalt-coral", tone: "vivid", name: "코발트와 산호", note: "코발트 번호와 산호빛 낱말. parah 해설의 코발트와 같은 계열.", ink: "#141A26", accent: "#2347B0", line: "#A2A8B2", tint: "#E1E6EF", moss: "#D04A2E", wood: "#9A5A2C", brass: "#E8A55C", steel: "#535C6B" },
  { id: "matcha-plum", hidden: true, tone: "vivid", name: "말차와 자두", note: "자두빛 번호 옆의 말차. 낮고 진한 대비.", ink: "#1E1B1F", accent: "#7E2457", line: "#A9A6AA", tint: "#E8E9DC", moss: "#5E7F16", wood: "#7A5136", brass: "#C9C25A", steel: "#5B5A5E" },
  { id: "saffron-ink", hidden: true, tone: "vivid", name: "사프란과 먹", note: "먹색 구조에 사프란 번호, 깊은 청록 낱말. 번호가 가장 밝다.", ink: "#121413", accent: "#C06A00", line: "#A5A9A7", tint: "#F1E9D8", moss: "#1F5E50", wood: "#6B4A2E", brass: "#E9B949", steel: "#565B59" },
  { id: "violet-ochre", tone: "vivid", name: "제비꽃과 황토", note: "제비꽃 번호와 황토빛 낱말. 오래된 책 천의 맞색.", ink: "#1D1A24", accent: "#5A3C8F", line: "#A9A6B0", tint: "#E8E4EF", moss: "#A2740F", wood: "#7A5536", brass: "#D9B25A", steel: "#5C5966" },
  { id: "pine-plum", tone: "vivid", name: "솔잎과 자두", note: "솔잎 번호와 자두빛 낱말. 초록이 앞에 서는 단 하나.", ink: "#16211A", accent: "#1E7A45", line: "#A3ACA5", tint: "#E0ECE3", moss: "#8A2A63", wood: "#76503A", brass: "#C9B45A", steel: "#56625A" },
  { id: "peony-slate", tone: "vivid", name: "모란과 청회", note: "민화의 모란빛 번호와 푸른 잿빛 낱말.", ink: "#201A1E", accent: "#B0246E", line: "#A8A5AA", tint: "#EEE2E8", moss: "#4E6A80", wood: "#7C4E44", brass: "#D79AB4", steel: "#5D5A60" },
  { id: "sumi", tone: "mono", name: "먹 하나", note: "흑백 인쇄용. 번호도 낱말도 먹의 농담으로만.", ink: "#151515", accent: "#151515", line: "#A6A6A6", tint: "#E6E6E6", moss: "#5A5A5A", wood: "#3A3A3A", brass: "#9A9A9A", steel: "#5E5E5E" },
];

// 고르는 칸에 보이는 팔레트 — 기본 하나, 선명한 맞색, 흑백 순.
export const PICKABLE: Palette[] = PALETTES.filter((p) => !p.hidden);

export function palette(id: string | null | undefined): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

// 팔레트를 CSS 변수로 — 학습지 한 장의 style 에 얹는다.
export function paletteVars(p: Palette): Record<string, string> {
  return {
    "--ws-ink": p.ink,
    "--ws-accent": p.accent,
    "--ws-line": p.line,
    "--ws-tint": p.tint,
    "--ws-moss": p.moss,
    "--ws-wood": p.wood,
    "--ws-brass": p.brass,
    "--ws-steel": p.steel,
  };
}
