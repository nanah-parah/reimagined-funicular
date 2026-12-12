import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { allRowsOr } from "./allRows";
import { finalKind } from "./essay";
import { GENERIC, diagnose, hypotheses, stairLens, stairRows, termOf, type Level, type StairRow, type Counter, type Evidence, type Hypothesis, type Note, type Read, type Trap } from "./cause";
import { kstDay } from "./ledger";

// 오답 경로 사전을 읽어 원인 후보를 붙이고, 학생의 실수 지도를 세운다. 서비스 키로 읽는다.
// item_traps 는 학생 기기로 나가지 않는다. 화면에는 원인 이름과 그 값이 나오는 길만 보인다.

export async function trapsFor(itemIds: string[]): Promise<Map<string, Trap[]>> {
  const out = new Map<string, Trap[]>();
  if (itemIds.length === 0) return out;
  const ids = [...new Set(itemIds)];
  const admin = createSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 300) {
    const { data, error } = await admin.from("item_traps").select("item_id, value, cause, how").in("item_id", ids.slice(i, i + 300));
    if (error) return out; // 표가 아직 없으면(마이그레이션 전) 조용히 미상으로
    for (const t of (data ?? []) as (Trap & { item_id: string })[]) out.set(t.item_id, [...(out.get(t.item_id) ?? []), { value: t.value, cause: t.cause, how: t.how }]);
  }
  return out;
}

// 오답 줄들에 원인 후보를 붙인다(채점하는 그 자리에서).
export async function causesOf(rows: { item_id: string; kind: string; answer: string; submitted: string }[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (rows.length === 0) return out;
  const traps = await trapsFor(rows.map((r) => r.item_id));
  rows.forEach((r, i) => out.set(i, diagnose(finalKind(r.kind, r.answer), r.answer, r.submitted, traps.get(r.item_id) ?? [])));
  return out;
}

// 아직 읽지 않았거나(null) 미상('')인 오답을 지금 사전으로 다시 읽는다. 사전이 자라면 지난 기록도 따라 읽힌다.
export async function settleCauses(studentId: string): Promise<void> {
  const admin = createSupabaseAdmin();
  const rows = await allRowsOr<{ id: number; item_id: string; submitted: string; cause: string | null }>(() =>
    admin.from("attempts").select("id, item_id, submitted, cause").eq("student_id", studentId).eq("verdict", "wrong").or("cause.is.null,cause.eq.").order("id")
  ).catch(() => []);
  if (rows.length === 0) return;
  const ids = [...new Set(rows.map((r) => r.item_id))];
  const [traps, keys, kinds] = await Promise.all([
    trapsFor(ids),
    allRowsOr<{ item_id: string; answer: string }>(() => admin.from("item_answers").select("item_id, answer").in("item_id", ids).order("item_id")),
    allRowsOr<{ id: string; answer_kind: string }>(() => admin.from("items").select("id, answer_kind").in("id", ids).order("id")),
  ]);
  const keyBy = new Map(keys.map((k) => [k.item_id, k.answer]));
  const kindBy = new Map(kinds.map((k) => [k.id, k.answer_kind]));
  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const key = keyBy.get(r.item_id);
    const c = key ? diagnose(finalKind(kindBy.get(r.item_id) ?? "", key), key, r.submitted, traps.get(r.item_id) ?? []) : "";
    if (r.cause === c) continue;
    groups.set(c, [...(groups.get(c) ?? []), r.id]);
  }
  for (const [c, list] of groups) {
    for (let i = 0; i < list.length; i += 200) await admin.from("attempts").update({ cause: c }).in("id", list.slice(i, i + 200));
  }
}

// ───────── 실수 지도 ─────────
export type MistakeMap = {
  terms: string[]; // 기록이 있는 학기(최근 먼저)
  term: string; // 지금 보는 학기('' = 전체)
  wrongs: number; // 이 학기의 오답(문항 단위)
  read: number; // 그 가운데 원인 후보가 붙은 것
  hyps: (Hypothesis & { causeName: string; family: string; how: string; typeName: string; unit: string })[];
  families: { family: string; n: number; codes: number }[];
  notes: (Note & { causeName: string; typeName: string })[];
  types: { code: string; name: string }[]; // 관찰을 남길 때 고를 유형
  stairs: (StairRow & { name: string })[]; // 계단 층: 유형마다 오른 단과 멈춘 단
  stops: { step: number; codes: string[]; level: Level }[];
  links: { code: string; needs: string; why: string; name: string; state: "wrong" | "right" | "none" }[]; // 연결 층
  firstFix: { first: number; fixed: number }; // 문항 층: 첫 답이 틀린 문항, 그 가운데 고친 답으로 맞힌 문항
};

type A = {
  id: number;
  item_id: string;
  verdict: string;
  submitted: string;
  created_at: string;
  cause: string | null;
  items: { parah_code: string; seq: string; book_no: string; twin_step: number | null; textbooks: { title: string } | null } | null;
};

export async function mistakeMap(studentId: string, term: string | undefined): Promise<MistakeMap> {
  await settleCauses(studentId);
  const admin = createSupabaseAdmin();
  const all = await allRowsOr<A>(() =>
    admin
      .from("attempts")
      .select("id, item_id, verdict, submitted, created_at, cause, items(parah_code, seq, book_no, twin_step, textbooks(title))")
      .eq("student_id", studentId)
      .in("verdict", ["wrong", "correct"])
      .order("id")
  ).catch(() => [] as A[]);
  const terms = [...new Set(all.filter((a) => a.verdict === "wrong").map((a) => termOf(kstDay(a.created_at))))].sort().reverse();
  const cur = term === "all" ? "" : term && terms.includes(term) ? term : terms[0] ?? "";
  const inTerm = all.filter((a) => !cur || termOf(kstDay(a.created_at)) === cur);
  const wrong = inTerm.filter((a) => a.verdict === "wrong" && a.items?.parah_code);
  const evidence: Evidence[] = wrong
    .filter((a) => a.cause)
    .map((a) => ({
      attempt_id: a.id,
      item_id: a.item_id,
      code: a.items!.parah_code,
      cause: a.cause!,
      at: a.created_at,
      submitted: a.submitted,
      where: `${a.items!.textbooks?.title ?? ""} ${a.items!.book_no || a.items!.seq}`.trim(),
    }));
  const causeKeys = new Set(evidence.flatMap((e) => e.cause.split("|")));
  // 반대 근거: 같은 유형에서 맞힌 문항 가운데 같은 함정이 있는 것
  const codes = new Set(evidence.map((e) => e.code));
  const rightRows = inTerm.filter((a) => a.verdict === "correct" && codes.has(a.items?.parah_code ?? ""));
  const rightTraps = await trapsFor(rightRows.map((r) => r.item_id));
  const counters: (Counter & { causes: string[] })[] = rightRows
    .map((r) => ({ item_id: r.item_id, code: r.items!.parah_code, at: r.created_at, causes: (rightTraps.get(r.item_id) ?? []).map((t) => t.cause).filter((c) => causeKeys.has(c)) }))
    .filter((c) => c.causes.length);

  const { data: nraw, error: nerr } = await admin
    .from("mistake_notes")
    .select("id, layer, step, code, cause, read, memo, created_at, profiles!mistake_notes_created_by_fkey(name)")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(200);
  const notes: Note[] = nerr
    ? []
    : ((nraw ?? []) as unknown as { id: number; layer: number; step: number | null; code: string; cause: string; read: Read; memo: string; created_at: string; profiles: { name: string } | null }[])
        .filter((n) => !cur || termOf(kstDay(n.created_at)) === cur)
        .map((n) => ({ id: n.id, layer: n.layer, step: n.step, code: n.code, cause: n.cause, read: n.read, memo: n.memo, at: n.created_at, by: n.profiles?.name ?? "" }));

  const hs = hypotheses(evidence, counters, notes);
  const allCodes = [...new Set([...wrong.map((a) => a.items!.parah_code), ...inTerm.filter((a) => a.items?.twin_step != null).map((a) => a.items!.parah_code), ...notes.map((n) => n.code).filter(Boolean)])];
  const [{ data: types }, { data: causes }] = await Promise.all([
    allCodes.length ? admin.from("types").select("code, name, unit").in("code", allCodes) : Promise.resolve({ data: [] }),
    allCodes.length ? admin.from("type_causes").select("code, key, name, family").in("code", allCodes) : Promise.resolve({ data: [] }),
  ]);
  const typeBy = new Map(((types ?? []) as { code: string; name: string; unit: string }[]).map((t) => [t.code, t]));
  const causeBy = new Map(((causes ?? []) as { code: string; key: string; name: string; family: string }[]).map((c) => [`${c.code} ${c.key}`, c]));
  const nameOf = (code: string, key: string) => GENERIC[key]?.name ?? causeBy.get(`${code} ${key}`)?.name ?? "";
  const famOf = (code: string, key: string) => GENERIC[key]?.family ?? causeBy.get(`${code} ${key}`)?.family ?? "";

  // 그 값이 나오는 길(가장 최근 근거의 문항에서)
  const lastIds = hs.map((h) => h.evidence.at(-1)!.item_id);
  const lastTraps = await trapsFor(lastIds);
  const hyps = hs.map((h) => ({
    ...h,
    causeName: nameOf(h.code, h.cause),
    family: famOf(h.code, h.cause),
    how: (lastTraps.get(h.evidence.at(-1)!.item_id) ?? []).find((t) => t.cause === h.cause && t.how)?.how ?? "",
    typeName: typeBy.get(h.code)?.name ?? "",
    unit: typeBy.get(h.code)?.unit ?? "",
  }));

  const fam = new Map<string, { n: number; codes: Set<string> }>();
  for (const h of hyps) {
    if (!h.family) continue;
    const f = fam.get(h.family) ?? { n: 0, codes: new Set<string>() };
    f.n += h.evidence.length;
    f.codes.add(h.code);
    fam.set(h.family, f);
  }
  // 계단 층
  const stairs = stairRows(
    inTerm
      .filter((a) => a.items?.twin_step != null && a.items.parah_code)
      .map((a) => ({ code: a.items!.parah_code, step: a.items!.twin_step!, item_id: a.item_id, verdict: a.verdict as "correct" | "wrong" }))
  );
  const stops = stairLens(stairs);
  // 연결 층: 되풀이 가설이 있거나 계단에서 멈춘 유형의 선수 유형
  const deep = [...new Set([...hyps.filter((h) => h.level === "repeat").map((h) => h.code), ...stairs.filter((r) => r.stop !== null).map((r) => r.code)])];
  const { data: lraw, error: lerr } = deep.length ? await admin.from("type_links").select("code, needs, why").in("code", deep) : { data: [], error: null };
  const lrows = lerr ? [] : ((lraw ?? []) as { code: string; needs: string; why: string }[]);
  const needNames = lrows.length ? (((await admin.from("types").select("code, name").in("code", lrows.map((l) => l.needs))).data ?? []) as { code: string; name: string }[]) : [];
  const stateOfCode = (code: string): "wrong" | "right" | "none" => {
    const mine = all.filter((a) => a.items?.parah_code === code);
    if (mine.length === 0) return "none";
    return mine.some((a) => a.verdict === "wrong" && a.cause !== null) && !mine.some((a) => a.verdict === "correct") ? "wrong" : mine.some((a) => a.verdict === "correct") ? "right" : "wrong";
  };
  const links = lrows.map((l) => ({ ...l, name: needNames.find((n) => n.code === l.needs)?.name ?? "", state: stateOfCode(l.needs) }));
  // 문항 층: 첫 답과 고친 답
  const seq = new Map<string, string[]>();
  for (const a of inTerm.filter((x) => x.items?.twin_step == null)) seq.set(a.item_id, [...(seq.get(a.item_id) ?? []), a.verdict]);
  const firsts = [...seq.values()].filter((v) => v[0] === "wrong");
  const firstFix = { first: firsts.length, fixed: firsts.filter((v) => v.includes("correct")).length };

  const wrongItems = new Map<string, boolean>();
  for (const a of wrong) wrongItems.set(a.item_id, (wrongItems.get(a.item_id) ?? false) || Boolean(a.cause));
  return {
    terms,
    term: cur,
    wrongs: wrongItems.size,
    read: [...wrongItems.values()].filter(Boolean).length,
    hyps,
    families: [...fam].map(([family, f]) => ({ family, n: f.n, codes: f.codes.size })).sort((a, b) => b.n - a.n),
    notes: notes.map((n) => ({ ...n, causeName: n.cause ? nameOf(n.code, n.cause) : "", typeName: typeBy.get(n.code)?.name ?? "" })),
    types: allCodes.map((c) => ({ code: c, name: typeBy.get(c)?.name ?? "" })).sort((a, b) => a.code.localeCompare(b.code)),
    stairs: stairs.map((r) => ({ ...r, name: typeBy.get(r.code)?.name ?? "" })),
    stops,
    links,
    firstFix,
  };
}

// 오답 계단에서: 원인 후보와 그 원인의 이름·길. 학생 화면에는 단정하지 않는 말로만.
export async function causeLabel(itemId: string, code: string, cause: string): Promise<{ name: string; how: string; generic: boolean } | null> {
  const key = cause.split("|")[0];
  if (!key) return null;
  if (GENERIC[key]) return { name: GENERIC[key].name, how: "", generic: true };
  const admin = createSupabaseAdmin();
  const [{ data: c }, traps] = await Promise.all([admin.from("type_causes").select("name").eq("code", code).eq("key", key).maybeSingle(), trapsFor([itemId])]);
  if (!c) return null;
  return { name: c.name as string, how: (traps.get(itemId) ?? []).find((t) => t.cause === key)?.how ?? "", generic: false };
}
