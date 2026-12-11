// PostgREST 는 한 번에 최대 1000줄만 준다(.limit(5000) 이어도 조용히 1000에서 잘린다).
// 1000줄씩 .range() 로 넘겨 끝까지 읽는다. make() 는 부를 때마다 새 쿼리를 만들어야 하고,
// 같은 줄이 두 쪽에 걸리지 않도록 끝에 겹치지 않는 칸(id 등)으로 정렬해 둔다.

type Page = { data: unknown; error: { message: string } | null };
type Ranged = { range: (from: number, to: number) => PromiseLike<Page> };

export const PAGE = 1000;

export async function allRows<T>(make: () => Ranged, max = 50000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await make().range(from, Math.min(from + PAGE, max) - 1);
    if (error) {
      if (from === 0) throw new Error(error.message);
      break;
    }
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

// 오류면 빈 목록(예전 .data ?? [] 와 같은 너그러움). SQL 실행 전 칸이 없을 때 등.
export async function allRowsOr<T>(make: () => Ranged, max = 50000): Promise<T[]> {
  try {
    return await allRows<T>(make, max);
  } catch {
    return [];
  }
}
