import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Verdict } from "./grading";
import { itemState, type ItemState } from "./progress";
import { buildLadder, currentTwin, wrongOrigins, type Ladder, type Twin } from "./rebuild";
import { allRows, allRowsOr } from "./allRows";
import { causeLabel, trapsFor } from "./causeData";
import { firstCause } from "./cause";

// 학생 한 명의 오답 계단들. 서비스 키로 읽으므로 부르는 쪽이 학생 본인(또는 그 학생을 보는 선생님)인지 먼저 확인한다.
// 정답은 여기서 꺼내지 않는다. 쌍둥이 본문은 지금 풀 단계의 것만 꺼낸다.

export type LadderView = {
  ladder: Ladder;
  name: string; // 유형 이름
  unit: string;
  where: string; // ORIGIN 이 있던 곳: "마플시너지 0257"
  mine: string; // ORIGIN 에 마지막으로 놓은 답
  missedAt: string;
  cause: { name: string; how: string; generic: boolean } | null; // ORIGIN 의 마지막 오답에서 읽힌 원인 후보(가설)
};

export type TwinCard = {
  id: string;
  step: number;
  body: string | null;
  choices: string;
  answer_kind: string;
  state: ItemState;
  tries: number;
  last: string;
};

type Row = {
  item_id: string;
  verdict: Verdict;
  submitted: string;
  created_at: string;
  cause?: string | null;
  items: { parah_code: string; twin_step: number | null; seq: string; book_no: string; textbooks: { title: string } | null } | null;
};

async function attemptsOf(studentId: string): Promise<Row[]> {
  const admin = createSupabaseAdmin();
  const run = (cols: string) => () =>
    admin
      .from("attempts")
      .select(`item_id, verdict, submitted, created_at, ${cols}items(parah_code, twin_step, seq, book_no, textbooks(title))`)
      .eq("student_id", studentId)
      .order("created_at")
      .order("id");
  // 원인 칸(cause)은 2026-12_platform_wrong_causes.sql 뒤에 생긴다. 그 전이면 원인 없이 읽는다.
  return allRows<Row>(run("cause, ")).catch(() => allRowsOr<Row>(run("")));
}

export async function myLadders(studentId: string): Promise<LadderView[]> {
  const rows = await attemptsOf(studentId);
  const origins = wrongOrigins(
    rows.map((r) => ({ item_id: r.item_id, code: r.items?.parah_code ?? "", verdict: r.verdict, created_at: r.created_at, twin_step: r.items?.twin_step ?? null }))
  );
  const codes = [...origins.keys()];
  if (codes.length === 0) return [];
  const admin = createSupabaseAdmin();
  const [{ data: tw }, { data: types }] = await Promise.all([
    allRowsOr<unknown>(() => admin.from("items").select("id, parah_code, twin_step, twin_of").not("twin_step", "is", null).in("parah_code", codes).order("id")).then((data) => ({ data })),
    admin.from("types").select("code, name, unit").in("code", codes),
  ]);
  const twins: Twin[] = ((tw ?? []) as { id: string; parah_code: string; twin_step: number; twin_of: string | null }[]).map((t) => ({
    id: t.id,
    code: t.parah_code,
    step: t.twin_step,
    twin_of: t.twin_of,
  }));
  const trapMap = await trapsFor(twins.map((t) => t.id));
  for (const t of twins) t.traps = [...new Set((trapMap.get(t.id) ?? []).map((x) => x.cause))];
  const typeBy = new Map(((types ?? []) as { code: string; name: string; unit: string }[]).map((t) => [t.code, t]));
  const verdicts = new Map<string, Verdict[]>();
  const last = new Map<string, Row>();
  for (const r of rows) {
    verdicts.set(r.item_id, [...(verdicts.get(r.item_id) ?? []), r.verdict]);
    last.set(r.item_id, r);
  }
  const views = await Promise.all(codes
    .map(async (code) => {
      const oid = origins.get(code)![0].id;
      const cause = firstCause(last.get(oid)?.cause);
      const ladder = buildLadder(code, origins.get(code)!, twins, (id) => verdicts.get(id) ?? [], cause);
      const o = last.get(ladder.origin.id);
      const t = typeBy.get(code);
      return {
        cause: cause ? await causeLabel(oid, code, cause) : null,
        ladder,
        name: t?.name ?? "",
        unit: t?.unit ?? "",
        where: o?.items ? `${o.items.textbooks?.title ?? "교재"} ${o.items.book_no || o.items.seq}` : "",
        mine: o?.submitted ?? "",
        missedAt: ladder.origin.at,
      };
    }));
  return views.sort((a, b) => (a.missedAt < b.missedAt ? 1 : -1));
}

// 계단 하나의 단계 카드들. 본문은 지금 풀 단계와 이미 맞힌 단계만(잠긴 단계는 열지 않는다).
export async function ladderCards(studentId: string, view: LadderView): Promise<Map<number, TwinCard>> {
  const l = view.ladder;
  const now = currentTwin(l);
  const ids = l.rungs.map((r) => r.twin?.id).filter(Boolean) as string[];
  const show = l.rungs.filter((r) => r.twin && (r.state === "correct" || r.twin.id === now?.id)).map((r) => r.twin!.id);
  const admin = createSupabaseAdmin();
  const [{ data: items }, { data: bodies }, { data: att }] = await Promise.all([
    ids.length ? admin.from("items").select("id, answer_kind").in("id", ids) : Promise.resolve({ data: [] }),
    show.length ? admin.from("item_bodies").select("item_id, body, choices").in("item_id", show) : Promise.resolve({ data: [] }),
    ids.length
      ? admin.from("attempts").select("item_id, verdict, submitted").eq("student_id", studentId).in("item_id", ids).order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const kindBy = new Map(((items ?? []) as { id: string; answer_kind: string }[]).map((i) => [i.id, i.answer_kind]));
  const bodyBy = new Map(((bodies ?? []) as { item_id: string; body: string; choices: string }[]).map((b) => [b.item_id, b]));
  const tries = new Map<string, { v: Verdict[]; last: string }>();
  for (const a of (att ?? []) as { item_id: string; verdict: Verdict; submitted: string }[]) {
    const e = tries.get(a.item_id) ?? { v: [], last: "" };
    e.v.push(a.verdict);
    e.last = a.submitted;
    tries.set(a.item_id, e);
  }
  const out = new Map<number, TwinCard>();
  for (const r of l.rungs) {
    if (!r.twin) continue;
    const e = tries.get(r.twin.id);
    const s = itemState(e?.v ?? []);
    const b = bodyBy.get(r.twin.id);
    out.set(r.step, {
      id: r.twin.id,
      step: r.step,
      body: b?.body ?? null,
      choices: b?.choices ?? "",
      answer_kind: kindBy.get(r.twin.id) ?? "수",
      state: s.state,
      tries: s.tries,
      last: e?.last ?? "",
    });
  }
  return out;
}
