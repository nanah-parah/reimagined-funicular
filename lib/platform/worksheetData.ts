import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { DEFAULT_COURSE, isCourse } from "./courses";
import type { Verdict } from "./grading";
import { wrongOrigins } from "./rebuild";
import { bookRun, formNote, headOf, splitOf, type Head, type Split, isAutoMast, isForm, mastDefaults, pickOwn, pickTwins, type Form, type PoolItem } from "./worksheet";
import type { SheetItem } from "@/app/(platform)/components/worksheet/Sheet";

// 학습지 만들기의 자료 — 서비스 키로 읽는다. 부르기 전에 원장·부원장·강사인지 확인한다.
// 문항 본문은 item_bodies(선생님만 읽음)에서. 시중교재 본문은 저장하지 않으므로 '교재 번호'로만 찍힌다.

export type TypeRow = { code: string; unit: string; name: string; own: number; twins: number[] };

// 유형 체계 — 과정 하나 안에서. 과정 칸이 아직 없는 DB(SQL 실행 전)면 전부를 공통수학1로 본다.
export async function typeCatalog(course = DEFAULT_COURSE): Promise<{ unit: string; types: TypeRow[] }[]> {
  const admin = createSupabaseAdmin();
  const byCourse = await admin.from("types").select("code, unit, name").eq("course", course).order("code").limit(2000);
  const typesQ = byCourse.error
    ? course === DEFAULT_COURSE
      ? admin.from("types").select("code, unit, name").order("code").limit(2000)
      : Promise.resolve({ data: [] })
    : Promise.resolve(byCourse);
  const [{ data: types }, { data: own }, { data: twins }] = await Promise.all([
    typesQ,
    admin.from("items").select("parah_code, textbooks!inner(kind)").eq("textbooks.kind", "own").is("twin_step", null).neq("parah_code", "").limit(10000),
    admin.from("items").select("parah_code, twin_step").not("twin_step", "is", null).limit(10000),
  ]);
  const ownN = new Map<string, number>();
  for (const r of (own ?? []) as { parah_code: string }[]) ownN.set(r.parah_code, (ownN.get(r.parah_code) ?? 0) + 1);
  const tw = new Map<string, number[]>();
  for (const r of (twins ?? []) as { parah_code: string; twin_step: number }[]) {
    const a = tw.get(r.parah_code) ?? [0, 0, 0, 0];
    a[r.twin_step] += 1;
    tw.set(r.parah_code, a);
  }
  const units = new Map<string, TypeRow[]>();
  for (const t of (types ?? []) as { code: string; unit: string; name: string }[]) {
    const row = { ...t, own: ownN.get(t.code) ?? 0, twins: tw.get(t.code) ?? [0, 0, 0, 0] };
    units.set(t.unit, [...(units.get(t.unit) ?? []), row]);
  }
  // 단원 순서는 코드 순서(P1-01 …)를 따른다
  return [...units.entries()]
    .map(([unit, list]) => ({ unit, types: list }))
    .sort((a, b) => a.types[0].code.localeCompare(b.types[0].code));
}

// 한 권에 든 유형과 문항 수 — 교재를 출처로 고르면 그 책의 유형만 보인다
export async function bookTypeCounts(bookId: string): Promise<Map<string, number>> {
  const { data } = await createSupabaseAdmin().from("items").select("parah_code").eq("textbook_id", bookId).is("twin_step", null).neq("parah_code", "").limit(10000);
  const m = new Map<string, number>();
  for (const r of (data ?? []) as { parah_code: string }[]) m.set(r.parah_code, (m.get(r.parah_code) ?? 0) + 1);
  return m;
}

export type Recipient = { kind: "c" | "s"; id: string; name: string; students: string[] };

// "c:<반 id>" 또는 "s:<학생 id>" → 받는 학생들
export async function recipientOf(to: string): Promise<Recipient | null> {
  const [kind, id] = to.split(":");
  if (!id || (kind !== "c" && kind !== "s")) return null;
  const admin = createSupabaseAdmin();
  if (kind === "s") {
    const { data } = await admin.from("profiles").select("id, name").eq("id", id).eq("role", "student").maybeSingle();
    return data ? { kind, id, name: data.name as string, students: [id] } : null;
  }
  const [{ data: k }, { data: members }] = await Promise.all([
    admin.from("classes").select("id, name").eq("id", id).maybeSingle(),
    admin.from("student_details").select("student_id").eq("class_id", id),
  ]);
  if (!k) return null;
  return { kind, id, name: k.name as string, students: ((members ?? []) as { student_id: string }[]).map((m) => m.student_id) };
}

// 학습지의 출처 — 매쓰플랫처럼 먼저 어디서 문항을 꺼낼지 고른다(12-11 원장 요청).
//   unit   단원 과정: 유형 체계에서 고르고 쌍둥이·ELICIT 문항으로
//   own    자체교재 한 권: 그 책에 든 유형만, 그 책 문항으로
//   market 시중교재 한 권: 본문이 없으니 교재 번호로 찍힌다
//   exam   기출문제: 자리만. 아직 들어온 자료가 없다
export const ORIGINS = ["unit", "own", "market", "exam"] as const;
export type Origin = (typeof ORIGINS)[number];
export const ORIGIN_LABEL: Record<Origin, string> = { unit: "단원 과정", own: "자체교재", market: "시중교재", exam: "기출문제" };

export type Plan = {
  course: string; // 과정 — 학교급 → 과정 → 출처 순서로 고른다
  origin: Origin;
  src: string; // 자체교재·시중교재일 때 고른 책
  form: Form;
  source: "twin" | "own";
  steps: number[];
  per: number;
  order: "type" | "mix";
  codes: string[];
  seed: number;
  to: string;
  book: string; // 씨앗 없는 유형을 낼 시중교재
  split: Split | null; // 기본형 6분할·4분할
  head: Head | null; // 기본형 머리: 학습지 띠형 · 기출 v5
};

export function readPlan(p: Record<string, string | string[] | undefined>): Plan {
  const one = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[])[0] : (p[k] as string | undefined)) ?? "";
  const many = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[]) : p[k] ? [p[k] as string] : []);
  const form = isForm(one("form")) ? (one("form") as Form) : "basic";
  const steps = many("step").map(Number).filter((n) => n >= 0 && n <= 3);
  const origin = form === "rebuild" ? "unit" : ((ORIGINS as readonly string[]).includes(one("origin")) ? (one("origin") as Origin) : "unit");
  return {
    course: isCourse(one("course")) ? one("course") : DEFAULT_COURSE,
    origin,
    src: origin === "own" || origin === "market" ? one("src") : "",
    form,
    source: form === "rebuild" ? "twin" : one("source") === "own" ? "own" : "twin",
    steps: form === "rebuild" ? [0, 1, 2] : steps.length ? steps.sort() : [0, 1, 2],
    per: Math.min(6, Math.max(1, Number(one("per")) || 2)),
    order: one("order") === "mix" ? "mix" : "type",
    codes: many("code").filter(Boolean),
    seed: Number(one("seed")) || 1,
    to: one("to"),
    book: one("book"),
    split: splitOf(form, one("split")),
    head: headOf(form, one("head")),
  };
}

export type Picked = { item_id: string; code: string; step: number | null; label: string };
export type BookTask = { code: string; from: string; to: string; count: number };
export type Built = { picks: Picked[]; missing: string[]; bookTasks: BookTask[]; note: string };

// 고른 유형·폼·받는 사람으로 학습지에 들어갈 문항을 정한다. 같은 입력이면 같은 결과(seed).
export async function buildPicks(plan: Plan, who: Recipient | null): Promise<Built> {
  const admin = createSupabaseAdmin();
  if (plan.codes.length === 0) return { picks: [], missing: [], bookTasks: [], note: "" };
  const students = who?.students ?? [];

  // 받는 학생들이 이미 답을 놓은 문항 — 안 푼 것을 먼저 고른다
  type A = { item_id: string; verdict: Verdict; created_at: string; student_id: string; items: { parah_code: string; twin_step: number | null; seq: string; book_no: string; textbook_id: string } | null };
  let attempts: A[] = [];
  if (students.length) {
    const { data } = await admin
      .from("attempts")
      .select("item_id, verdict, created_at, student_id, items(parah_code, twin_step, seq, book_no, textbook_id)")
      .in("student_id", students)
      .limit(20000);
    attempts = (data ?? []) as unknown as A[];
  }
  const seen = new Set(attempts.map((a) => a.item_id));

  let picks: Picked[] = [];
  let missingCodes: string[] = [];
  let note = "";

  if (plan.form === "rebuild") {
    // 리빌드는 학생 한 명의 두 번 놓친 문항에서 시작한다
    if (who?.kind !== "s") return { picks: [], missing: [], bookTasks: [], note: "리빌드는 학생 한 명을 골라야 만들 수 있습니다." };
    const origins = wrongOrigins(
      attempts.map((a) => ({ item_id: a.item_id, code: a.items?.parah_code ?? "", verdict: a.verdict, created_at: a.created_at, twin_step: a.items?.twin_step ?? null }))
    );
    const pool = await twinPool(plan.codes);
    const without: string[] = [];
    for (const code of plan.codes) {
      const o = origins.get(code)?.[0];
      if (!o) {
        without.push(code);
        continue;
      }
      const at = attempts.find((a) => a.item_id === o.id)?.items;
      picks.push({ item_id: o.id, code, step: null, label: at ? await whereLabel(at.textbook_id, at.book_no || at.seq) : "" });
      const t = pickTwins([code], [0, 1, 2], pool, seen, "type");
      picks.push(...t.picks.map((p) => ({ item_id: p.itemId, code, step: p.step, label: "" })));
      if (t.missing.length) missingCodes.push(code);
    }
    if (without.length) note = `${without.join(", ")} — 이 학생이 두 번 놓친 문항이 없어 뺐습니다.`;
  } else if (plan.origin === "exam") {
    return { picks: [], missing: [], bookTasks: [], note: "기출문제는 아직 들어온 자료가 없습니다." };
  } else if (plan.origin === "own" || plan.origin === "market") {
    if (!plan.src) return { picks: [], missing: [], bookTasks: [], note: "책을 고르면 그 책의 문항으로 만듭니다." };
    const { data } = await admin
      .from("items")
      .select("id, parah_code, seq")
      .eq("textbook_id", plan.src)
      .is("twin_step", null)
      .in("parah_code", plan.codes)
      .limit(5000);
    const pool: PoolItem[] = ((data ?? []) as { id: string; parah_code: string; seq: string }[]).map((i) => ({ id: i.id, code: i.parah_code, step: null, seq: i.seq }));
    const r = pickOwn(plan.codes, plan.per, pool, seen, plan.order, plan.seed);
    picks = r.picks.map((p) => ({ item_id: p.itemId, code: p.code, step: null, label: "" }));
    missingCodes = r.missing.map((m) => m.code);
  } else if (plan.source === "twin") {
    const pool = await twinPool(plan.codes);
    const r = pickTwins(plan.codes, plan.steps, pool, seen, plan.order, plan.seed);
    picks = r.picks.map((p) => ({ item_id: p.itemId, code: p.code, step: p.step, label: "" }));
    missingCodes = [...new Set(r.missing.map((m) => m.code))].filter((c) => !picks.some((p) => p.code === c));
  } else {
    const { data } = await admin
      .from("items")
      .select("id, parah_code, seq, textbooks!inner(kind)")
      .eq("textbooks.kind", "own")
      .is("twin_step", null)
      .in("parah_code", plan.codes)
      .limit(5000);
    const pool: PoolItem[] = ((data ?? []) as unknown as { id: string; parah_code: string; seq: string }[]).map((i) => ({ id: i.id, code: i.parah_code, step: null, seq: i.seq }));
    const r = pickOwn(plan.codes, plan.per, pool, seen, plan.order, plan.seed);
    picks = r.picks.map((p) => ({ item_id: p.itemId, code: p.code, step: null, label: "" }));
    missingCodes = r.missing.map((m) => m.code);
  }

  // 씨앗이 없는 유형은 학생이 가진 시중교재의 번호로
  const bookTasks: BookTask[] = [];
  if (missingCodes.length && plan.book && plan.origin === "unit") {
    const { data } = await admin.from("items").select("seq, parah_code").eq("textbook_id", plan.book).limit(5000);
    const rows = ((data ?? []) as { seq: string; parah_code: string }[]).map((r) => ({ seq: r.seq, code: r.parah_code }));
    for (const code of missingCodes) {
      const run = bookRun(rows, code);
      if (run) bookTasks.push({ code, ...run });
    }
  }
  return { picks, missing: missingCodes, bookTasks, note };
}

async function twinPool(codes: string[]): Promise<PoolItem[]> {
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("items").select("id, parah_code, twin_step, seq").not("twin_step", "is", null).in("parah_code", codes).limit(5000);
  return ((data ?? []) as { id: string; parah_code: string; twin_step: number; seq: string }[]).map((i) => ({ id: i.id, code: i.parah_code, step: i.twin_step, seq: i.seq }));
}

const titleCache = new Map<string, string>();
async function bookTitle(id: string) {
  if (!titleCache.has(id)) {
    const { data } = await createSupabaseAdmin().from("textbooks").select("title").eq("id", id).maybeSingle();
    titleCache.set(id, (data?.title as string) ?? "교재");
  }
  return titleCache.get(id)!;
}
async function whereLabel(textbookId: string, no: string) {
  return `${await bookTitle(textbookId)} · ${no}번`;
}

// 학습지에 찍을 본문. 본문이 없는 문항(시중교재)은 교재 이름과 번호로.
export async function sheetItems(picks: Picked[]): Promise<SheetItem[]> {
  if (picks.length === 0) return [];
  const admin = createSupabaseAdmin();
  const ids = picks.map((p) => p.item_id);
  const [{ data: items }, { data: bodies }] = await Promise.all([
    admin.from("items").select("id, seq, book_no, textbook_id, twin_step, textbooks(title, kind)").in("id", ids),
    admin.from("item_bodies").select("item_id, body, choices, points").in("item_id", ids),
  ]);
  type I = { id: string; seq: string; book_no: string; textbook_id: string; twin_step: number | null; textbooks: { title: string; kind: string } | null };
  const byId = new Map(((items ?? []) as unknown as I[]).map((i) => [i.id, i]));
  const bodyOf = new Map(((bodies ?? []) as { item_id: string; body: string; choices: string; points: number | null }[]).map((b) => [b.item_id, b]));
  return picks.map((p) => {
    const it = byId.get(p.item_id);
    const b = bodyOf.get(p.item_id);
    const ref = it ? `${it.textbooks?.title ?? "교재"} ${it.book_no || it.seq}` : "교재";
    return {
      body: b?.body || null,
      choices: b?.choices || "",
      points: b?.points ?? null,
      ref,
      group: p.code,
      step: p.step ?? (it?.twin_step ?? null),
      origin: p.label,
    };
  });
}

export type WorksheetRow = {
  id: string; no: number; form: Form; palette: string; word_a: string; word_b: string; lead: string; stanza: string;
  category: string; note: string; for_label: string; created_at: string;
  split?: number | null; // 표에 칸이 없던 때 만든 학습지는 없음 → 6분할
  head?: string | null; // 없으면 학습지 띠형
  spine?: string | null;
};

// 만든 학습지 한 장 — 인쇄 화면과 학생 과제가 같이 쓴다.
export async function loadWorksheet(id: string): Promise<{ ws: WorksheetRow; items: SheetItem[]; codes: string[] } | null> {
  const admin = createSupabaseAdmin();
  const { data: ws } = await admin.from("worksheets").select("*").eq("id", id).maybeSingle();
  if (!ws) return null;
  const { data: rows } = await admin.from("worksheet_items").select("pos, label, item_id, items(parah_code, twin_step)").eq("worksheet_id", id).order("pos");
  type R = { pos: number; label: string; item_id: string; items: { parah_code: string; twin_step: number | null } | null };
  const list = (rows ?? []) as unknown as R[];
  const picks: Picked[] = list.map((r) => ({ item_id: r.item_id, code: r.items?.parah_code ?? "", step: r.items?.twin_step ?? null, label: r.label }));
  const row = ws as WorksheetRow;
  const items = await sheetItems(picks);
  // 자동 문안은 실제 문항 수로 다시 쓴다(예전에 '0문항'으로 저장된 학습지도 바로잡힌다)
  const n = items.length;
  const d = mastDefaults(row.form, n || 6, headOf(row.form, row.head));
  const fixed: WorksheetRow = {
    ...row,
    lead: isAutoMast(row.form, "lead", row.lead) ? d.lead : row.lead,
    note: isAutoMast(row.form, "note", row.note)
      ? formNote(row.form, n, row.form === "essay" ? items.reduce((a, b) => a + (b.points ?? 0), 0) || undefined : undefined)
      : row.note,
  };
  return { ws: fixed, items, codes: [...new Set(picks.map((p) => p.code))] };
}
