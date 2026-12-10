// 교재 한 권 = (이름 × 과목). 단원은 문항(items.part)에 적혀 있다. (12-11 원장: 단원별로 나누면 목록이 너무 길어진다)

type BookLike = { part?: string | null; subject?: string | null };

// 책 이름 옆에 붙는 작은 글씨. 한 권으로 합친 책은 과목을, 예전처럼 단원으로 나뉜 책은 단원을.
export function volumeOf(b: BookLike | null | undefined): string {
  if (!b) return "";
  return !b.part || b.part === "전권" ? (b.subject ?? "") : b.part;
}

export type UnitRun = { part: string; from: string; to: string; n: number };

// 한 권 안의 단원과 그 번호 범위 — 숙제를 단원 단위로 고를 때 쓴다. 번호 순서대로.
export function unitRuns(rows: { part: string; seq: string }[]): UnitRun[] {
  const m = new Map<string, UnitRun>();
  for (const r of rows) {
    if (!r.part) continue;
    const u = m.get(r.part);
    if (!u) m.set(r.part, { part: r.part, from: r.seq, to: r.seq, n: 1 });
    else {
      u.n += 1;
      if (r.seq < u.from) u.from = r.seq;
      if (r.seq > u.to) u.to = r.seq;
    }
  }
  return [...m.values()].sort((a, b) => a.from.localeCompare(b.from));
}
