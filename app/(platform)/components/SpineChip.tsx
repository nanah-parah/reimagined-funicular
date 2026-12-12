import { spineName, spineTone } from "@/lib/platform/bookSpine";

// 작은 책등 칩: 표·목록 줄 앞에 그 책의 숲색 농도만 보인다(원장 12-13, 학생 교재 카드와 같은 색).
// 학습지는 가장 짙은 칸(6)을 쓴다.
export function SpineChip({ title, sheet = false, size = "s" }: { title?: string; sheet?: boolean; size?: "s" | "m" }) {
  const tone = sheet ? 6 : spineTone(title ?? "");
  return <i className="p-spinechip" data-tone={tone} data-size={size} aria-hidden="true" title={sheet ? "학습지" : spineName(title ?? "")} />;
}
