import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { DEFAULT_COURSE, isCourse } from "./courses";
import type { Verdict } from "./grading";
import { wrongOrigins } from "./rebuild";
import { fillLead, leadTemplate } from "./mastCopy";
import { arrange, isOrder, type Lay, type Order, bookRun, bookGroups, formNote, headOf, splitOf, type Head, type Split, isAutoMast, isForm, mastDefaults, bookPicks, pickOwn, pickTwins, wsNo, type BookUnit, type Form, type PoolItem } from "./worksheet";
import type { SheetItem } from "@/app/(platform)/components/worksheet/Sheet";
import { allRows, allRowsOr } from "./allRows";
import { trapPrefer } from "./weakness";
import { WRONG_SRC, wayOf, wrongPicks, type Way } from "./wrongSheet";
import { roundKey, verdictsByRound } from "./hub";
import { itemsOfAssignment } from "./assignmentItems";

// 학습지 만들기의 자료 — 서비스 키로 읽는다. 부르기 전에 원장·부원장·강사인지 확인한다.
// 문항 본문은 item_bodies(선생님만 읽음)에서. 시중교재 본문은 저장하지 않으므로 '교재 번호'로만 찍힌다.

export type TypeRow = { code: string; unit: string; name: string; own: number; twins: number[] };

// 유형 체계 — 과정 하나 안에서. 과정 칸이 아직 없는 DB(SQL 실행 전)면 전부를 공통수학1로 본다.
export async function typeCatalog(course = DEFAULT_COURSE): Promise<{ unit: string; types: TypeRow[] }[]> {
  const admin = createSupabaseAdmin();
  type T = { code: string; unit: string; name: string };
  // 과정 칸이 없으면(SQL 실행 전) 첫 쪽에서 오류 → 공통수학1이면 전부, 아니면 빈 목록.
  const typesQ = allRows<T>(() => admin.from("types").select("code, unit, name").eq("course", course).order("code")).catch(() =>
    course === DEFAULT_COURSE ? allRowsOr<T>(() => admin.from("types").select("code, unit, name").order("code")) : ([] as T[]),
  );
  const [types, own, twins] = await Promise.all([
    typesQ,
    allRowsOr<{ parah_code: string }>(() => admin.from("items").select("parah_code, textbooks!inner(kind)").eq("textbooks.kind", "own").is("twin_step", null).neq("parah_code", "").order("id")),
    allRowsOr<{ parah_code: string; twin_step: number }>(() => admin.from("items").select("parah_code, twin_step").not("twin_step", "is", null).order("id")),
  ]);
  const ownN = new Map<string, number>();
  for (const r of own) ownN.set(r.parah_code, (ownN.get(r.parah_code) ?? 0) + 1);
  const tw = new Map<string, number[]>();
  for (const r of twins) {
    const a = tw.get(r.parah_code) ?? [0, 0, 0, 0];
    a[r.twin_step] += 1;
    tw.set(r.parah_code, a);
  }
  const units = new Map<string, TypeRow[]>();
  for (const t of types) {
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
  const admin = createSupabaseAdmin();
  const rows = await allRowsOr<{ parah_code: string }>(() => admin.from("items").select("parah_code").eq("textbook_id", bookId).is("twin_step", null).neq("parah_code", "").order("id"));
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.parah_code, (m.get(r.parah_code) ?? 0) + 1);
  return m;
}

// 번호로 고르기 — 책의 문항을 단원 → 묶음(STEP·유제…) → 번호 순서로. 쪽 정보가 들어오면 쪽으로 바꾼다.
export async function bookNumbers(bookId: string, withBody: boolean): Promise<BookUnit[]> {
  const admin = createSupabaseAdmin();
  type R = { seq: string; book_no: string; part: string; parah_code: string; page?: number | null; item_bodies?: { body: string } | { body: string }[] | null };
  const rows = await allRowsOr<R>(() =>
    admin.from("items").select(withBody ? "seq, book_no, part, parah_code, page, item_bodies(body)" : "seq, book_no, part, parah_code, page").eq("textbook_id", bookId).is("twin_step", null).order("seq").order("id")
  );
  const bodyOf = (r: R) => {
    const b = Array.isArray(r.item_bodies) ? r.item_bodies[0] : r.item_bodies;
    return b?.body ?? "";
  };
  return bookGroups(rows.map((r) => ({ seq: r.seq, book_no: r.book_no, part: r.part, parah_code: r.parah_code, body: bodyOf(r), page: r.page ?? null })));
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
//   unit   단원 과정: 유형 체계에서 고르고 쌍둥이 은행에서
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
  counts: number[]; // 쌍둥이: STEP 0–3 에서 유형마다 몇 문항씩(합이 유형마다 문항 수)
  per: number;
  order: Order; // 유형순 · 단원 안에서 섞기 · 단원 넘나들며 섞기
  lay: Lay; // 같은 문제의 쌍둥이: 붙여 두기 · 흩어 두기
  time: number; // 넘나들며 섞기의 시간 칸(분, 0 = 없음)
  codes: string[];
  by: "no" | "type"; // 책 출처: 번호로 고르기(기본, 매쓰플랫처럼) · 유형으로 고르기
  nos: string[]; // 번호로 고른 문항(그 책의 seq)
  keep: boolean; // 번호로: 고른 원문항을 넣는다
  tw: number; // 번호로: 문항마다 같은 유형 쌍둥이 몇 개
  qt: "all" | "mc" | "sa"; // 문제 타입
  fresh: boolean; // 받는 학생이 이미 푼 문항 빼기
  seed: number;
  to: string;
  book: string; // 씨앗 없는 유형을 낼 시중교재
  split: Split; // 나눔: 템플릿마다 고를 수 있는 것만
  head: Head | null; // 기본형 머리: 학습지 띠형 · 기출 v5
  wrong: string; // 오답학습지 출처(w:학습지 · a:교재 숙제 · i:교재 회차). 비면 보통 학습지
  way: Way; // 오답학습지 방식: 그대로 · 쌍둥이 · 둘 다
  cap: number; // 유형별 최대 문제 수(0 = 제한 없음)
  wc: Map<string, string>; // 반 약점 초안: 유형 → 원인 key. 그 함정이 든 쌍둥이를 먼저 고른다

};

export function readPlan(p: Record<string, string | string[] | undefined>): Plan {
  const one = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[])[0] : (p[k] as string | undefined)) ?? "";
  const many = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[]) : p[k] ? [p[k] as string] : []);
  const wrong = WRONG_SRC.test(one("wrong")) ? one("wrong") : "";
  // 템플릿 카드는 form 칸 하나로 고른다: 조색(color)은 기본형에 한 칸 헤더
  const form0 = one("form") === "color" ? "basic" : isForm(one("form")) ? (one("form") as Form) : "basic";
  // 오답학습지는 리빌드(계단) 폼으로 만들지 않는다
  const form = wrong && form0 === "rebuild" ? "basic" : form0;
  const steps = many("step").map(Number).filter((n) => n >= 0 && n <= 3);
  // 쌍둥이 단계별 문항 수 n0–n3. 없으면 고른 STEP마다 1문항(예전 주소).
  const hasCounts = [0, 1, 2, 3].some((n) => one(`n${n}`) !== "");
  const counts = [0, 1, 2, 3].map((n) => Math.min(4, Math.max(0, Math.floor(Number(one(`n${n}`)) || 0))));
  const origin = form === "rebuild" ? "unit" : ((ORIGINS as readonly string[]).includes(one("origin")) ? (one("origin") as Origin) : "unit");
  return {
    course: isCourse(one("course")) ? one("course") : DEFAULT_COURSE,
    origin,
    src: origin === "own" || origin === "market" ? one("src") : "",
    form,
    source: "twin", // 단원 과정은 쌍둥이만(원장 12-11: 자체교재 원문항은 출처 자체교재에서)
    steps: form === "rebuild" ? [0, 1, 2] : hasCounts && counts.some(Boolean) ? [0, 1, 2, 3].filter((n) => counts[n] > 0) : steps.length ? steps.sort() : wrong ? [0] : [0, 1, 2],
    counts: hasCounts && counts.some(Boolean) ? counts : [0, 1, 2, 3].map((n) => ((steps.length ? steps : wrong ? [0] : [0, 1, 2]).includes(n) ? 1 : 0)),
    per: Math.min(6, Math.max(1, Number(one("per")) || (origin === "unit" ? 1 : 2))),
    order: isOrder(one("order")) ? (one("order") as Order) : "type",
    // 배치 기본: 유형순이면 붙여 두기, 섞으면 흩어 두기(twin-ladder)
    lay: one("lay") === "far" ? "far" : one("lay") === "near" ? "near" : isOrder(one("order")) && one("order") !== "type" ? "far" : "near",
    time: one("order") === "mixall" ? Math.min(180, Math.max(0, Math.floor(Number(one("time")) || 0))) : 0,
    codes: many("code").filter(Boolean),
    by: one("by") === "type" ? "type" : "no",
    nos: many("no").filter((v) => /^[0-9A-Za-z_-]{1,16}$/.test(v)).slice(0, 300),
    // 번호로 고르면 기본은 고른 문항마다 쌍둥이 1개(원장 12-13). 시중교재는 원문항 본문이 없어 쌍둥이만 넣는다(원장 12-13).
    keep: origin === "market" ? false : one("keep") !== "0",
    tw: one("tw") === "" ? 1 : Math.min(3, Math.max(origin === "market" ? 1 : 0, Math.floor(Number(one("tw")) || 0))),
    qt: one("qt") === "mc" ? "mc" : one("qt") === "sa" ? "sa" : "all",
    fresh: one("fresh") === "1",
    seed: Number(one("seed")) || 1,
    to: one("to"),
    book: one("book"),
    split: splitOf(form, one("split"), true),
    // 원장 12-15: 기본형 머리는 먹·레드 v5(exam, 기본)와 한 칸(color, 팔레트를 쓰는 판) 둘. 띠형은 새로 만드는 학습지에서 뺐고,
    // 예전에 띠형으로 만든 학습지는 저장된 값(head 없음)대로 띠형으로 열린다.
    head: headOf(form, one("form") === "color" || one("head") === "color" ? "color" : "exam"),
    wrong,
    way: wayOf(one("way")),
    cap: Math.min(9, Math.max(0, Number(one("cap")) || 0)),
    wc: new Map(many("wc").map((v) => v.split(":")).filter((p) => p.length === 2 && /^[A-Za-z0-9-]{1,20}$/.test(p[0]) && /^[A-Za-z0-9_-]{1,30}$/.test(p[1])) as [string, string][]),
  };
}

export type Picked = { item_id: string; code: string; step: number | null; label: string };
export type BookTask = { code: string; from: string; to: string; count: number };
export type Built = { picks: Picked[]; missing: string[]; bookTasks: BookTask[]; note: string };

// 고른 유형·폼·받는 사람으로 학습지에 들어갈 문항을 정한다. 같은 입력이면 같은 결과(seed).
export async function buildPicks(plan: Plan, who: Recipient | null): Promise<Built> {
  const admin = createSupabaseAdmin();
  if (plan.codes.length === 0 && plan.nos.length === 0 && !plan.wrong) return { picks: [], missing: [], bookTasks: [], note: "" };
  const students = who?.students ?? [];

  // 받는 학생들이 이미 답을 놓은 문항 — 안 푼 것을 먼저 고른다
  type A = { item_id: string; verdict: Verdict; created_at: string; student_id: string; items: { parah_code: string; twin_step: number | null; seq: string; book_no: string; textbook_id: string } | null };
  let attempts: A[] = [];
  if (students.length) {
    attempts = await allRowsOr<A>(() =>
      admin
        .from("attempts")
        .select("item_id, verdict, created_at, student_id, items(parah_code, twin_step, seq, book_no, textbook_id)")
        .in("student_id", students)
        .order("id")
    );
  }
  const seen = new Set(attempts.map((a) => a.item_id));

  let picks: Picked[] = [];
  let missingCodes: string[] = [];
  let note = "";

  if (plan.wrong) {
    if (who?.kind !== "s") return { picks: [], missing: [], bookTasks: [], note: "오답학습지는 학생 한 명에게 만듭니다." };
    const src = await wrongSource(plan.wrong, who.id);
    if (!src) return { picks: [], missing: [], bookTasks: [], note: "오답학습지의 출처를 찾지 못했습니다." };
    if (src.wrong.length === 0) return { picks: [], missing: [], bookTasks: [], note: `${src.label}에는 틀린 문제가 없습니다.` };
    const pool = plan.way === "same" ? [] : await twinPool([...new Set(src.wrong.map((w) => w.code))]);
    const r = wrongPicks(src.wrong, plan.way, plan.steps, plan.cap, pool, seen, plan.order === "type" ? "type" : "mix", plan.seed);
    const notes: string[] = [];
    if (r.fallback.length) notes.push(`${r.fallback.join(", ")}: 쌍둥이가 없어 ${plan.way === "twin" ? "틀린 문제를 그대로 넣었습니다" : "틀린 문제만 넣었습니다"}.`);
    if (r.capped) notes.push(`유형별 최대 ${plan.cap}문항이라 ${r.capped}문항을 뺐습니다.`);
    return { picks: r.picks.map((p) => ({ item_id: p.itemId, code: p.code, step: p.step, label: p.label })), missing: [], bookTasks: [], note: notes.join(" ") };
  }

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
    if (without.length) note = `${without.join(", ")}: 이 학생이 두 번 놓친 문항이 없어 뺐습니다.`;
  } else if (plan.origin === "exam") {
    return { picks: [], missing: [], bookTasks: [], note: "기출문제는 아직 들어온 자료가 없습니다." };
  } else if ((plan.origin === "own" || plan.origin === "market") && plan.by === "no") {
    if (!plan.src) return { picks: [], missing: [], bookTasks: [], note: "책을 고르면 그 책의 문항으로 만듭니다." };
    if (plan.nos.length === 0) return { picks: [], missing: [], bookTasks: [], note: "" };
    const { data } = await admin.from("items").select("id, parah_code, seq, answer_kind").eq("textbook_id", plan.src).is("twin_step", null).in("seq", plan.nos);
    const chosen = ((data ?? []) as { id: string; parah_code: string; seq: string; answer_kind: string }[]).map((i) => ({ id: i.id, code: i.parah_code, seq: i.seq, kind: i.answer_kind }));
    const codes = [...new Set(chosen.map((c) => c.code).filter(Boolean))];
    const pool =
      plan.tw > 0 && codes.length
        ? (
            await allRowsOr<{ id: string; parah_code: string; twin_step: number; seq: string; answer_kind: string }>(() =>
              admin.from("items").select("id, parah_code, twin_step, seq, answer_kind").not("twin_step", "is", null).in("parah_code", codes).order("id")
            )
          ).map((i) => ({ id: i.id, code: i.parah_code, seq: i.seq, kind: i.answer_kind, step: i.twin_step }))
        : [];
    const r = bookPicks(chosen, pool, seen, { keep: plan.keep, twins: plan.tw, qtype: plan.qt, fresh: plan.fresh, cap: plan.cap, order: "type", seed: plan.seed });
    picks = arrange(r, plan, (p) => p.of ?? p.code).map((p) => ({ item_id: p.itemId, code: p.code, step: p.step, label: p.label }));
    if (plan.tw > 0) {
      const short = codes.filter((c) => !pool.some((p) => p.code === c));
      if (short.length) note = `쌍둥이가 아직 없는 유형 ${short.length}개는 원문항만 넣었습니다.`;
    }
  } else if (plan.origin === "market" && !plan.src) {
    return { picks: [], missing: [], bookTasks: [], note: "책을 고르면 그 책의 유형으로 쌍둥이를 채웁니다." };
  } else if (plan.origin === "own") {
    // 시중교재는 본문이 없어 유형으로 골라도 쌍둥이 은행에서 채운다(아래 twin 갈래, 원장 12-13)
    if (!plan.src) return { picks: [], missing: [], bookTasks: [], note: "책을 고르면 그 책의 문항으로 만듭니다." };
    const data = await allRowsOr<{ id: string; parah_code: string; seq: string }>(() =>
      admin.from("items").select("id, parah_code, seq").eq("textbook_id", plan.src).is("twin_step", null).in("parah_code", plan.codes).order("id")
    );
    const pool: PoolItem[] = data.map((i) => ({ id: i.id, code: i.parah_code, step: null, seq: i.seq }));
    const r = pickOwn(plan.codes, plan.per, pool, seen, "type");
    picks = arrange(r.picks, plan).map((p) => ({ item_id: p.itemId, code: p.code, step: null, label: "" }));
    missingCodes = r.missing.map((m) => m.code);
  } else if (plan.source === "twin") {
    const pool = await twinPool(plan.codes);
    // 반 약점 초안이면 그 반의 원인 후보가 든 쌍둥이를 먼저
    const pref = plan.wc.size ? await trapPrefer(plan.wc, pool.map((p) => p.id)) : null;
    const r = pickTwins(plan.codes, plan.steps, pool, seen, "type", 1, plan.counts, pref ? (p) => pref.has(`${p.id} ${plan.wc.get(p.code)}`) : undefined);
    picks = arrange(r.picks, plan).map((p) => ({ item_id: p.itemId, code: p.code, step: p.step, label: "" }));
    missingCodes = [...new Set(r.missing.map((m) => m.code))].filter((c) => !picks.some((p) => p.code === c));
  } else {
    const data = await allRowsOr<{ id: string; parah_code: string; seq: string }>(() =>
      admin.from("items").select("id, parah_code, seq, textbooks!inner(kind)").eq("textbooks.kind", "own").is("twin_step", null).in("parah_code", plan.codes).order("id")
    );
    const pool: PoolItem[] = data.map((i) => ({ id: i.id, code: i.parah_code, step: null, seq: i.seq }));
    const r = pickOwn(plan.codes, plan.per, pool, seen, "type");
    picks = arrange(r.picks, plan).map((p) => ({ item_id: p.itemId, code: p.code, step: null, label: "" }));
    missingCodes = r.missing.map((m) => m.code);
  }

  // 씨앗이 없는 유형은 학생이 가진 시중교재의 번호로
  const bookTasks: BookTask[] = [];
  if (missingCodes.length && plan.book && plan.origin === "unit") {
    const data = await allRowsOr<{ seq: string; parah_code: string }>(() => admin.from("items").select("seq, parah_code").eq("textbook_id", plan.book).order("id"));
    const rows = data.map((r) => ({ seq: r.seq, code: r.parah_code }));
    for (const code of missingCodes) {
      const run = bookRun(rows, code);
      if (run) bookTasks.push({ code, ...run });
    }
  }
  return { picks, missing: missingCodes, bookTasks, note };
}

async function twinPool(codes: string[]): Promise<PoolItem[]> {
  const admin = createSupabaseAdmin();
  const data = await allRowsOr<{ id: string; parah_code: string; twin_step: number; seq: string; twin_of: string | null }>(() =>
    admin.from("items").select("id, parah_code, twin_step, seq, twin_of").not("twin_step", "is", null).in("parah_code", codes).order("id")
  );
  return data.map((i) => ({ id: i.id, code: i.parah_code, step: i.twin_step, seq: i.seq, twinOf: i.twin_of }));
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
  sheet_date?: string | null; // 헤더 date 칸 — SQL 실행 전에 만든 학습지는 없음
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
    // 단원·성격 문안은 저장된 틀 그대로 문항 수만 다시(성격은 저장되지 않으니 틀에서 읽는다)
    lead: leadTemplate(row.lead) && row.form === "basic" ? fillLead(leadTemplate(row.lead)!, n) : isAutoMast(row.form, "lead", row.lead) ? d.lead : row.lead,
    note: isAutoMast(row.form, "note", row.note)
      ? / · (?:섞기|넘나들며 섞기|\d+분)$/.test(row.note)
        ? row.note.replace(/\d+문항/, `${n}문항`)
        : formNote(row.form, n, row.form === "essay" ? items.reduce((a, b) => a + (b.points ?? 0), 0) || undefined : undefined)
      : row.note,
  };
  return { ws: fixed, items, codes: [...new Set(picks.map((p) => p.code))] };
}

export type WrongSource = { label: string; total: number; decided: number; wrong: { id: string; code: string; no: string }[]; picked?: boolean };

// 쪽 번호 묶음을 짧게: [12,13,14,17] → "12~14·17쪽"
export function pagesLabel(pages: number[]): string {
  const ps = [...new Set(pages)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < ps.length; i++) {
    let j = i;
    while (j + 1 < ps.length && ps[j + 1] === ps[j] + 1) j++;
    runs.push(i === j ? `${ps[i]}` : `${ps[i]}~${ps[j]}`);
    i = j;
  }
  return runs.length ? `${runs.join("·")}쪽` : "";
}

// 오답학습지의 출처 하나에서 이 학생이 틀린 문항. 그 회차에서 처음 놓은 답이 틀린 것(채점 전 서술형은 뺀다).
export async function wrongSource(src: string, studentId: string): Promise<WrongSource | null> {
  if (!WRONG_SRC.test(src)) return null;
  const admin = createSupabaseAdmin();
  const [kind, id] = [src[0], src.slice(2, 38)];
  let label = "";
  let round = 1;
  let items: { id: string; parah_code: string; book_no: string; seq: string }[] = [];
  if (kind === "q") {
    // 쪽이나 문항으로 고른 문제 — 고른 문항 모두가 대상(틀렸는지는 고를 때 선생님이 봄)
    const seqs = src.slice(39).split(".");
    const { data: iss } = await admin.from("book_issues").select("round, student_id, textbook_id, textbooks(title)").eq("id", id).maybeSingle();
    if (!iss || iss.student_id !== studentId) return null;
    round = Number(iss.round) || 1;
    const rows = await allRowsOr<{ id: string; parah_code: string; book_no: string; seq: string; page: number | null }>(() =>
      admin.from("items").select("id, parah_code, book_no, seq, page").eq("textbook_id", iss.textbook_id as string).is("twin_step", null).in("seq", seqs).order("seq")
    );
    const title = (iss as unknown as { textbooks: { title: string } | null }).textbooks?.title ?? "교재";
    const pages = rows.map((r) => r.page).filter((p): p is number => typeof p === "number");
    label = `${title} ${pages.length === rows.length && pages.length ? pagesLabel(pages) : `${rows.length}문항`}${round > 1 ? ` · ${round}회독` : ""}`;
    const at = await allRowsOr<{ item_id: string; verdict: Verdict; created_at: string; round: number | null }>(() =>
      admin.from("attempts").select("item_id, verdict, created_at, round").eq("student_id", studentId).order("id")
    );
    const v = verdictsByRound(at);
    const decided = rows.filter((r) => { const f = v.get(roundKey(r.id, round))?.[0]; return f && f !== "pending"; }).length;
    return { label, total: rows.length, decided, picked: true, wrong: rows.map((it) => ({ id: it.id, code: it.parah_code, no: it.book_no || it.seq })) };
  }
  if (kind === "w") {
    const { data: ws } = await admin.from("worksheets").select("id, no").eq("id", id).maybeSingle();
    if (!ws) return null;
    label = `학습지 ${wsNo(Number(ws.no))}`;
    items = await itemsOfAssignment(admin, { worksheet_id: id, textbook_id: null, seq_from: null, seq_to: null });
  } else if (kind === "a") {
    const { data: a } = await admin.from("assignments").select("textbook_id, seq_from, seq_to, worksheet_id, round, textbooks(title)").eq("id", id).maybeSingle();
    if (!a) return null;
    round = Number(a.round) || 1;
    const t = (a as unknown as { textbooks: { title: string } | null }).textbooks;
    label = a.worksheet_id ? "학습지" : `${t?.title ?? "교재"} ${a.seq_from === a.seq_to ? a.seq_from : `${a.seq_from}~${a.seq_to}`}${round > 1 ? ` · ${round}회독` : ""}`;
    items = await itemsOfAssignment(admin, a as { textbook_id: string | null; seq_from: string | null; seq_to: string | null; worksheet_id: string | null });
  } else {
    const { data: iss } = await admin.from("book_issues").select("round, student_id, textbooks(title)").eq("id", id).maybeSingle();
    if (!iss || iss.student_id !== studentId) return null;
    round = Number(iss.round) || 1;
    label = `${(iss as unknown as { textbooks: { title: string } | null }).textbooks?.title ?? "교재"} ${round}회독 전체`;
    const { data: hw } = await admin.from("assignments").select("textbook_id, seq_from, seq_to, worksheet_id").eq("issue_id", id).order("seq_from");
    const seenIds = new Set<string>();
    for (const a of (hw ?? []) as { textbook_id: string | null; seq_from: string | null; seq_to: string | null; worksheet_id: string | null }[]) {
      for (const it of await itemsOfAssignment(admin, a)) {
        if (seenIds.has(it.id)) continue;
        seenIds.add(it.id);
        items.push(it);
      }
    }
    items.sort((x, y) => x.seq.localeCompare(y.seq));
  }
  const at = await allRowsOr<{ item_id: string; verdict: Verdict; created_at: string; round: number | null }>(() =>
    admin.from("attempts").select("item_id, verdict, created_at, round").eq("student_id", studentId).order("id")
  );
  const v = verdictsByRound(at);
  let decided = 0;
  const wrong: WrongSource["wrong"] = [];
  for (const it of items) {
    const first = v.get(roundKey(it.id, round))?.[0];
    if (!first || first === "pending") continue;
    decided += 1;
    if (first === "wrong") wrong.push({ id: it.id, code: it.parah_code, no: it.book_no || it.seq });
  }
  return { label, total: items.length, decided, wrong };
}
