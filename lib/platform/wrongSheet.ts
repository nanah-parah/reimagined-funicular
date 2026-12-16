// 오답학습지 — 매쓰플랫 「오답학습지 만들기」의 세 방식(A → A, A → A′, A → A + A′)을 파라 쌍둥이 단계로.
// 틀린 문제 = 그 회차에서 처음 놓은 답이 틀린 문항(정답률과 같은 기준). 여기는 순수 함수만.
import { STEP_TAG, shuffle, type Pick, type PoolItem } from "./worksheet";

export type Way = "same" | "twin" | "both";
export const WAYS: { key: Way; label: string; sub: string }[] = [
  { key: "same", label: "틀린 문제 그대로", sub: "A → A" },
  { key: "twin", label: "쌍둥이", sub: "A → A′" },
  { key: "both", label: "그대로 + 쌍둥이", sub: "A → A, A′" },
];
export const wayOf = (v: string | undefined): Way => (v === "same" || v === "both" ? v : "twin");

// 출처: w:학습지 · a:교재 숙제 한 건 · i:교재 한 권의 한 회차
// q:교재 회차:번호.번호… = 학생 › 교재에서 쪽이나 문항으로 고른 문제(매쓰플랫 「페이지별·문제별 오답학습지」, 원장 12-16)
export const WRONG_SRC = /^(?:[wai]:[0-9a-f-]{36}|q:[0-9a-f-]{36}:[0-9A-Za-z_-]{1,16}(?:\.[0-9A-Za-z_-]{1,16}){0,299})$/;
export const pickedSrc = (issueId: string, seqs: string[]) => `q:${issueId}:${seqs.join(".")}`;

export type WrongItem = { id: string; code: string };

// 틀린 문제마다 그대로(A)와 쌍둥이(A′, 고른 단계마다 하나)를 붙인다.
// 쌍둥이가 없는 유형은 A → A′ 에서도 원래 문항을 넣고 fallback 으로 알린다.
// 그 문항을 본뜬 쌍둥이(twin_of = 틀린 문항, 올림포스 문항별 쌍둥이 12-16)가 있으면 같은 단계에서 그것을 먼저 고른다.
// cap > 0 이면 한 유형이 학습지를 독차지하지 않게 유형마다 그 수까지만.
export function wrongPicks(
  wrong: WrongItem[],
  way: Way,
  steps: number[],
  cap: number,
  pool: PoolItem[],
  seen: Set<string>,
  order: "type" | "mix",
  seed = 1
): { picks: Pick[]; fallback: string[]; capped: number } {
  const picks: Pick[] = [];
  const fallback: string[] = [];
  const used = new Set<string>();
  const count = new Map<string, number>();
  let capped = 0;
  const add = (p: Pick) => {
    const n = count.get(p.code) ?? 0;
    if (cap > 0 && n >= cap) {
      capped += 1;
      return;
    }
    count.set(p.code, n + 1);
    picks.push(p);
  };
  for (const w of wrong) {
    if (way !== "twin") add({ itemId: w.id, code: w.code, step: null, label: "틀린 문제" });
    if (way === "same") continue;
    let got = 0;
    for (const step of steps) {
      const c = pool
        .filter((p) => p.code === w.code && p.step === step && !used.has(p.id))
        .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || Number(b.twinOf === w.id) - Number(a.twinOf === w.id) || a.seq.localeCompare(b.seq))[0];
      if (!c) continue;
      used.add(c.id);
      got += 1;
      add({ itemId: c.id, code: w.code, step, label: `쌍둥이 STEP ${step} ${STEP_TAG[step] ?? ""}`.trim() });
    }
    if (got === 0) {
      if (!fallback.includes(w.code)) fallback.push(w.code);
      if (way === "twin") add({ itemId: w.id, code: w.code, step: null, label: "틀린 문제 · 쌍둥이 없음" });
    }
  }
  return { picks: order === "mix" ? shuffle(picks, seed) : picks, fallback, capped };
}
