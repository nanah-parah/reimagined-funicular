// 파라 학습지 팔레트. 차분한 일곱(calm)은 학습지 패밀리 소스(parah-palettes.tex)와 같은 값,
// 선명한 맞색(vivid)은 12-10 원장 요청으로 더한 조합 — 번호(accent)와 두 번째 낱말(moss)이 서로 맞선다.
// 12-10 원장: 느낌이 겹치는 것은 줄인다. 번호 색의 색상이 서로 다른 영역에 오도록 남기고 나머지는 hidden.
// 모든 글자색은 흰 종이 위 대비 3:1 이상(번호·낱말은 굵은 큰 글자), 본문은 언제나 먹색.
// 색은 구조에만 들어가고, 문항 본문은 어떤 팔레트에서도 먹색이다.
// 12-11 원장 요청: 조합을 더 다양하게. 구조색(ink)이 먹 하나에 머물지 않고 감청·숲·와인·코코아까지 넓어진다.
// 무드로 묶어 보인다 — 넓게 깔리는 구조색 + 번호(포인트) + 두 번째 낱말.
export type Mood = "woody" | "forest" | "navy" | "pastel" | "vivid" | "mono";
// 12-11 원장: 무드 이름 대신 색 계열로 — 비슷한 색끼리. 우디·포레스트·네이비는 넓게 깔리는 구조색의 계열,
// 파스텔·비비드는 번호(포인트) 쪽의 결. 파스텔도 번호는 흰 종이에서 읽히는 진하기로 두고, 옅은 면이 파스텔이다.
export const MOODS: { key: Mood; label: string; note: string }[] = [
  { key: "woody", label: "우디", note: "코코아·올리브·점토·와인, 나무와 흙의 갈색 계열" },
  { key: "forest", label: "포레스트", note: "솔잎·세이지·물빛, 초록 계열" },
  { key: "navy", label: "네이비", note: "감청·청회·코발트, 푸른 계열" },
  { key: "pastel", label: "파스텔", note: "장미·라일락·복숭아·민트 · 옅은 면이 파스텔" },
  { key: "vivid", label: "비비드", note: "번호와 낱말이 서로 맞서는 선명한 색" },
  { key: "mono", label: "모노", note: "흑백 인쇄용" },
];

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
  mood?: Mood; // 고르는 칸의 묶음(12-11 원장: 견본을 크게, 조합을 더 다양하게)
  hidden?: boolean; // 고르는 칸에서 뺀 팔레트. 이미 만든 학습지는 그대로 그 색으로 열린다.
};

export const PALETTES: Palette[] = [
  { id: "snow", mood: "forest", name: "눈 쌓인 별장", note: "기본. 눈 덮인 마당, 소창 무명, 스테인리스와 소나무.", ink: "#1C2620", accent: "#A84A28", line: "#A3A8A4", tint: "#E1E6E2", moss: "#556343", wood: "#7E5E43", brass: "#CDAE6E", steel: "#5C6468" },
  { id: "rain-pine", hidden: true, name: "비 온 뒤 소나무숲", note: "젖은 솔잎과 흙. 가장 푸르고 가장 조용한 쪽.", ink: "#14241B", accent: "#8E4F2C", line: "#9DA89F", tint: "#D9E3DA", moss: "#4E6B4A", wood: "#7A5B40", brass: "#C9B27A", steel: "#56645B" },
  { id: "moss-bark", hidden: true, name: "이끼와 고목", note: "오래된 나무껍질과 그 위의 이끼. 가장 따뜻한 갈색.", ink: "#2A281E", accent: "#8F5A1E", line: "#A6A390", tint: "#E2E1D2", moss: "#5A6B2E", wood: "#7C5A3A", brass: "#CDB57A", steel: "#5F5D4C" },
  { id: "leather-smoke", hidden: true, name: "가죽과 차가운 연기", note: "오래된 서재의 가죽 의자, 꺼진 벽난로의 연기.", ink: "#221A16", accent: "#8A2F2A", line: "#A29D99", tint: "#E0DEDB", moss: "#5C6660", wood: "#6E4A33", brass: "#C7A372", steel: "#5E5853" },
  { id: "steel-walnut", hidden: true, name: "스테인리스와 호두나무", note: "정제된 주방의 금속 위에 놓인 호두나무 도마.", ink: "#1B2227", accent: "#A0522D", line: "#9EA5A9", tint: "#DEE2E4", moss: "#4F6470", wood: "#7A5537", brass: "#C9AD78", steel: "#566068" },
  { id: "glass-brass", hidden: true, name: "유리블럭과 간접광", note: "유리블럭 너머로 번지는 빛. 물빛 유리와 황동.", ink: "#1A2B2C", accent: "#935E1C", line: "#9CABA9", tint: "#D8E4E2", moss: "#4C6E66", wood: "#7D6444", brass: "#D8BE80", steel: "#556664" },
  { id: "amber-rose", hidden: true, name: "호박과 장미목", note: "향수병 속 호박빛과 장미목. 가장 깊고 낮은 저음.", ink: "#2A1E21", accent: "#A3424F", line: "#ADA19A", tint: "#EAE1DA", moss: "#6B5466", wood: "#85583F", brass: "#D6B27A", steel: "#66574F" },
  { id: "dancheong", mood: "vivid", tone: "vivid", name: "에메랄드와 주홍", note: "에메랄드 구조에 주홍 번호, 코발트 낱말. 단청의 맞색을 밝게.", ink: "#047857", accent: "#D9430F", line: "#93B9AE", tint: "#E6F2EE", moss: "#1D4ED8", wood: "#8E5628", brass: "#EA987B", steel: "#3C7061" },
  { id: "pomegranate-olive", mood: "vivid", tone: "vivid", name: "석류와 청록", note: "석류빛 구조에 청록 번호, 겨자 낱말.", ink: "#B4173A", accent: "#0E7C86", line: "#CC99A4", tint: "#F8E8EB", moss: "#A86A00", wood: "#48596B", brass: "#7AB7BC", steel: "#8B4554" },
  { id: "cobalt-coral", mood: "vivid", tone: "vivid", name: "코발트와 산호", note: "코발트 구조에 산호 번호, 에메랄드 낱말. parah 해설의 코발트.", ink: "#1D47C4", accent: "#E0482A", line: "#9BA9D2", tint: "#E8EDF9", moss: "#08875E", wood: "#9C4860", brass: "#EE9A8A", steel: "#475A93" },
  { id: "matcha-plum", hidden: true, tone: "vivid", name: "말차와 자두", note: "자두빛 번호 옆의 말차. 낮고 진한 대비.", ink: "#1E1B1F", accent: "#7E2457", line: "#A9A6AA", tint: "#E8E9DC", moss: "#5E7F16", wood: "#7A5136", brass: "#C9C25A", steel: "#5B5A5E" },
  { id: "saffron-ink", hidden: true, tone: "vivid", name: "사프란과 먹", note: "먹색 구조에 사프란 번호, 깊은 청록 낱말. 번호가 가장 밝다.", ink: "#121413", accent: "#C06A00", line: "#A5A9A7", tint: "#F1E9D8", moss: "#1F5E50", wood: "#6B4A2E", brass: "#E9B949", steel: "#565B59" },
  { id: "violet-ochre", mood: "vivid", tone: "vivid", name: "보라와 겨자", note: "제비꽃 보라 구조에 겨자 번호, 청록 낱말.", ink: "#5B21B6", accent: "#B07A00", line: "#AF9CCD", tint: "#EFE9F8", moss: "#0E7C86", wood: "#925B40", brass: "#D4B673", steel: "#63498C" },
  { id: "pine-plum", mood: "vivid", tone: "vivid", name: "초록과 자홍", note: "선명한 초록 구조에 자홍 번호, 코발트 낱말.", ink: "#0A7A3E", accent: "#C0267A", line: "#94B9A5", tint: "#E6F2EC", moss: "#2453C8", wood: "#804365", brass: "#DC88B6", steel: "#3F7156" },
  { id: "peony-slate", mood: "vivid", tone: "vivid", name: "자홍과 군청", note: "모란 자홍 구조에 군청 번호, 주황 낱말.", ink: "#A8155E", accent: "#2D4FD0", line: "#C998B0", tint: "#F6E8EF", moss: "#D2560E", wood: "#583BA8", brass: "#8C9EE5", steel: "#864465" },
  // ── 12-11 더한 조합 ──
  { id: "fog-slate", mood: "navy", name: "새벽 안개", note: "푸른 잿빛 구조에 물빛 번호. 가장 서늘하고 조용한 쪽.", ink: "#2B3A46", accent: "#4F6F8A", line: "#9FA4A7", tint: "#EAEEF1", moss: "#8B6A48", wood: "#425C72", brass: "#AAA58C", steel: "#4E545A" },
  { id: "linen-olive", mood: "woody", name: "리넨과 올리브", note: "마른 올리브 가지와 생리넨. 갈색 번호에 녹슨 붉은 낱말.", ink: "#38372A", accent: "#7A6A2A", line: "#A3A39F", tint: "#EFEDE5", moss: "#9A4E3A", wood: "#63582A", brass: "#BAA368", steel: "#54534D" },
  { id: "stone-sage", mood: "forest", name: "돌담과 세이지", note: "회색 돌담 위의 세이지 잎. 초록 번호, 흙빛 낱말.", ink: "#363834", accent: "#5A7659", line: "#A3A3A2", tint: "#EBEFEB", moss: "#9C5F3C", wood: "#4D604C", brass: "#AEA77A", steel: "#535452" },
  { id: "forest-camel", mood: "forest", name: "숲과 카멜", note: "짙은 숲색 구조에 카멜 번호, 버건디 낱말. 오래된 서재.", ink: "#1F3B2D", accent: "#9C6B38", line: "#9CA4A0", tint: "#F3EDE7", moss: "#6B2232", wood: "#705A34", brass: "#C8A36E", steel: "#48554F" },
  { id: "navy-burgundy", mood: "navy", name: "감청과 버건디", note: "감청 구조, 버건디 번호, 황동 낱말. 가장 단정한 조합.", ink: "#1E2A4A", accent: "#7B2236", line: "#9C9FA9", tint: "#EFE4E7", moss: "#94732F", wood: "#5A253D", brass: "#BB876D", steel: "#484D5C" },
  { id: "wine-brass", mood: "woody", name: "와인과 황동", note: "와인빛 구조에 황동 번호, 짙은 초록 낱말.", ink: "#4A1F2A", accent: "#8A6820", line: "#A99C9F", tint: "#F1EDE4", moss: "#2F4A3A", wood: "#744E24", brass: "#C0A264", steel: "#5C484D" },
  { id: "cocoa-terracotta", mood: "woody", name: "코코아와 테라코타", note: "코코아 구조에 테라코타 번호, 올리브 낱말. 구운 흙의 온기.", ink: "#3E2B20", accent: "#B0532C", line: "#A59F9C", tint: "#F6EAE6", moss: "#5E6E3A", wood: "#884528", brass: "#CF9A69", steel: "#564E49" },
  { id: "moss-terracotta", mood: "woody", name: "이끼와 토기", note: "이끼 구조에 토기 번호, 푸른 잿빛 낱말.", ink: "#33402A", accent: "#B35A32", line: "#A2A69F", tint: "#F6EBE6", moss: "#4A6B76", wood: "#86512F", brass: "#D09D6B", steel: "#51574D" },
  { id: "lake-reed", mood: "forest", name: "호수와 갈대", note: "깊은 물빛 구조에 청록 번호, 갈대빛 낱말.", ink: "#1E3A3C", accent: "#2B7676", line: "#9CA4A5", tint: "#E6EFEF", moss: "#9A7524", wood: "#266162", brass: "#9CA785", steel: "#485455" },
  { id: "clay-eucalyptus", mood: "woody", name: "점토와 유칼립투스", note: "붉은 흙 구조에 유칼립투스 번호, 점토 낱말.", ink: "#4A3226", accent: "#4C7A67", line: "#A9A29E", tint: "#EAEFED", moss: "#B0604A", wood: "#4B6150", brass: "#A9A980", steel: "#5C514B" },
  { id: "pine-mustard", mood: "forest", name: "전나무와 겨자", note: "밝은 전나무 구조에 겨자 번호, 녹슨 붉은 낱말.", ink: "#24503A", accent: "#9C7610", line: "#9EAAA4", tint: "#F3EFE2", moss: "#9A4630", wood: "#72691F", brass: "#C8A75E", steel: "#4A5E54" },
  { id: "cobalt-mustard", mood: "navy", name: "인디고와 귤", note: "쪽빛 구조에 귤빛 번호, 물빛 낱말.", ink: "#2B2F5C", accent: "#B85A14", line: "#9FA0AE", tint: "#F6EBE3", moss: "#3F7596", wood: "#874B2D", brass: "#D29D5F", steel: "#4E4F64" },
  { id: "tomato-sky", mood: "navy", name: "토마토와 하늘", note: "먹청 구조에 토마토 번호, 하늘빛 낱말.", ink: "#1E2B3C", accent: "#C93A24", line: "#9C9FA5", tint: "#F9E7E5", moss: "#2D73AE", wood: "#8D352C", brass: "#D99065", steel: "#484E55" },
  { id: "rose-milk", mood: "pastel", name: "장미 우유", note: "먼지 낀 장밋빛 구조, 장미 번호, 옅은 분홍 면.", ink: "#6A4452", accent: "#C0507A", line: "#E6C2CF", tint: "#F8E2EA", moss: "#61789E", wood: "#A24C6C", brass: "#DC9FB6", steel: "#6A595F" },
  { id: "lilac", mood: "pastel", name: "라일락", note: "보랏빛 구조에 라일락 번호, 청록 낱말.", ink: "#4F4777", accent: "#8064C4", line: "#D3C8EC", tint: "#EEE7F9", moss: "#4F8382", wood: "#6F5AA9", brass: "#B9AADF", steel: "#5E5A70" },
  { id: "peach", mood: "pastel", name: "복숭아", note: "흙빛 구조에 복숭아 번호, 세이지 낱말.", ink: "#6B4A3A", accent: "#CF6A45", line: "#EFCDB9", tint: "#FCE7DC", moss: "#5F8460", wood: "#AC5F41", brass: "#E5AD99", steel: "#6A5C54" },
  { id: "mint", mood: "pastel", name: "민트", note: "짙은 민트 구조에 민트 번호, 산호 낱말.", ink: "#2F5C55", accent: "#2E8F7C", line: "#BCE0D5", tint: "#DDF3EC", moss: "#C0634A", wood: "#2E7D6E", brass: "#8CC1B7", steel: "#4F6461" },
  { id: "sky", mood: "pastel", name: "하늘", note: "물빛 구조에 하늘 번호, 꿀빛 낱말.", ink: "#3E5A78", accent: "#4C86C6", line: "#C5D8EE", tint: "#E3EEFA", moss: "#A57B16", wood: "#4777AB", brass: "#9DBCE0", steel: "#566370" },
  { id: "graphite", mood: "mono", name: "흑연", note: "따뜻한 회색. 연필 자국 같은 먹빛.", ink: "#2E2B28", accent: "#6B645C", line: "#B8B1A9", tint: "#EEEBE6", moss: "#8A8278", wood: "#56504A", brass: "#AEAAA5", steel: "#4F4E4C" },
  { id: "sumi-silver", mood: "mono", name: "먹과 은회", note: "차가운 회색. 먹 구조에 은빛 번호.", ink: "#1E2226", accent: "#56606B", line: "#ABB2B9", tint: "#E8EBEE", moss: "#86909A", wood: "#424A53", brass: "#A2A8AE", steel: "#484A4B" },
  { id: "newsprint", mood: "mono", name: "신문", note: "회색 단계를 넓게. 진한 먹부터 옅은 망점까지.", ink: "#111111", accent: "#474747", line: "#9C9C9C", tint: "#DCDCDC", moss: "#7A7A7A", wood: "#343434", brass: "#9A9A9A", steel: "#424242" },
  { id: "mint-navy", mood: "navy", name: "민트와 감청", note: "감청 구조에 민트 번호, 벽돌 낱말. 옅은 면은 민트.", ink: "#1E2D4E", accent: "#24806F", line: "#9CA0AA", tint: "#DDF0EA", moss: "#AE5236", wood: "#226363", brass: "#9AAC82", steel: "#484F5D" },
  { id: "sumi", mood: "mono", tone: "mono", name: "먹 하나", note: "흑백 인쇄용. 번호도 낱말도 먹의 농담으로만.", ink: "#151515", accent: "#151515", line: "#A6A6A6", tint: "#E6E6E6", moss: "#5A5A5A", wood: "#3A3A3A", brass: "#9A9A9A", steel: "#5E5E5E" },
];

// 고르는 칸에 보이는 팔레트 — 무드 순서대로.
export const PICKABLE: Palette[] = PALETTES.filter((p) => !p.hidden && p.mood).sort(
  (a, b) => MOODS.findIndex((m) => m.key === a.mood) - MOODS.findIndex((m) => m.key === b.mood)
);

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
