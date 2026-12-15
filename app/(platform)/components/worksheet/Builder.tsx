import type { CSSProperties } from "react";
import Link from "next/link";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Me } from "@/lib/platform/session";
import LiveBuilder from "./LiveBuilder";
import { characterOf } from "@/lib/platform/mastCopy";
import { FORMS, STEP_TAG, formNote, orderNote, hasSpine, isAutoMast, mastDefaults, sampleItems, wsNo, type Form } from "@/lib/platform/worksheet";
import { MOODS, PICKABLE, palette } from "@/lib/platform/palettes";
import { ORIGINS, ORIGIN_LABEL, bookNumbers, bookTypeCounts, buildPicks, readPlan, recipientOf, sheetItems, typeCatalog, wrongSource } from "@/lib/platform/worksheetData";
import { WAYS } from "@/lib/platform/wrongSheet";
import { volumeOf } from "@/lib/platform/books";
import { COURSES, SCHOOL_LABEL, schoolOf } from "@/lib/platform/courses";
import { classesOf } from "@/lib/platform/board";
import { kstDay } from "@/lib/platform/ledger";
import Sheet from "./Sheet";
import { verseFor } from "@/lib/platform/verses";
import GroupToggle from "./GroupToggle";
import { mathText } from "@/lib/platform/mathText";
import Mast from "../Mast";
import { createWorksheetAction } from "@/app/(platform)/d/worksheets/actions";
import { classWeakness, type Weak } from "@/lib/platform/weakness";

// 학습지 만들기. 왼쪽: 01 유형 · 02 출제 대상 · 03 문항과 단계 · 헤더 문안. 오른쪽: 폼·나눔·팔레트를 미리보기 바로 위에.
// 고르는 동안은 주소(GET)로만 움직이고, 만들 때 한 번 서버 액션으로 보낸다.

type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined)) ?? "";

export default async function Builder({ me, sp, base }: { me: Me; sp: SP; base: string }) {
  const admin = createSupabaseAdmin();
  const teacher = me.role === "teacher";
  const mineClasses = teacher ? await classesOf(me.id) : null;

  const plan = readPlan(sp);
  const [catalog, { data: classesRaw }, { data: studentsRaw }, { data: details }, { data: books }, { data: recent }] = await Promise.all([
    typeCatalog(plan.course),
    admin.from("classes").select("id, name").order("name"),
    admin.from("profiles").select("id, name, login_id").eq("role", "student").eq("status", "active").order("login_id"),
    admin.from("student_details").select("student_id, class_id"),
    admin.from("textbooks").select("id, title, part, subject, kind, layer").order("title"),
    (teacher
      ? admin.from("worksheets").select("id, no, form, created_at, for_label, category").eq("created_by", me.id)
      : admin.from("worksheets").select("id, no, form, created_at, for_label, category")
    )
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const classOf = new Map(((details ?? []) as { student_id: string; class_id: string | null }[]).map((d) => [d.student_id, d.class_id]));
  const allowed = mineClasses ? new Set(mineClasses.map((k) => k.id)) : null;
  const classes = ((classesRaw ?? []) as { id: string; name: string }[]).filter((k) => !allowed || allowed.has(k.id));
  const students = ((studentsRaw ?? []) as { id: string; name: string; login_id: string }[]).filter((s) => !allowed || allowed.has(classOf.get(s.id) ?? ""));
  const className = new Map(classes.map((k) => [k.id, k.name]));

  // 출처로 고를 수 있는 책 — 쌍둥이 묶음(층 없는 자체 교재)은 빼고
  type B = { id: string; title: string; part: string; subject: string; kind: "own" | "market"; layer: string | null };
  const allBooks = ((books ?? []) as B[]).filter((b) => b.kind === "market" || !!b.layer);
  // 과정을 먼저 고르면 그 과정의 책만
  const shelf = allBooks.filter((b) => b.subject === plan.course);
  const haveCourse = new Set(allBooks.map((b) => b.subject));
  const shelfOf = (k: "own" | "market") => shelf.filter((b) => b.kind === k);
  const fromBook = plan.origin === "own" || plan.origin === "market";
  // 쌍둥이: 유형마다 몇 문항을 STEP별로 나눠 정한다(원장 요청 12-11). 합이 유형마다 문항 수.
  const twinCounts = (plan.origin === "unit" || (plan.origin === "market" && plan.by === "type")) && plan.source === "twin" && plan.form !== "rebuild" && !plan.wrong;
  const perType = plan.counts.reduce((a, b) => a + b, 0);
  const srcBook = fromBook ? shelf.find((b) => b.id === plan.src && b.kind === plan.origin) : undefined;
  const inBook = srcBook ? await bookTypeCounts(srcBook.id) : null;
  // 번호로 고르기(매쓰플랫처럼): 단원 → 묶음 → 번호 카드. 유형으로 고르기는 옆 탭.
  const byNo = fromBook && plan.by === "no";
  const numbers = byNo && srcBook ? await bookNumbers(srcBook.id, srcBook.kind === "own") : [];
  const typeNameOf = new Map(catalog.flatMap((u) => u.types.map((t) => [t.code, t.name] as const)));
  const pickedNo = new Set(plan.nos);
  // 책을 출처로 고르면 그 책에 든 유형만 보인다
  const units = inBook ? catalog.map((u) => ({ ...u, types: u.types.filter((t) => inBook.has(t.code)) })).filter((u) => u.types.length) : catalog;
  // 반 약점 초안(원장 12-12): 처음 열면 반 하나를 골라, 그 반이 최근 7일 처음 답을 가장 많이 틀린 유형으로 채운다.
  // 선생님은 고치기만 한다. 쌍둥이는 그 반의 원인 후보가 든 것부터(plan.wc).
  const draftable = plan.origin === "unit" && !plan.wrong && plan.form !== "rebuild";
  const knownCode = new Set(catalog.flatMap((u) => u.types.map((t) => t.code)));
  const activeIn = (classId: string) => students.filter((x) => classOf.get(x.id) === classId).map((x) => x.id);
  if (Object.keys(sp).length === 0 && draftable && classes.length) {
    const mine = teacher ? classes : (await classesOf(me.id)).filter((k) => classes.some((c) => c.id === k.id));
    let best: { id: string; n: number } | null = null;
    for (const k of (mine.length ? mine : classes).slice(0, 8)) {
      const n = (await classWeakness(activeIn(k.id))).filter((w) => knownCode.has(w.code)).reduce((a, w) => a + w.wrongs, 0);
      if (n > 0 && (!best || n > best.n)) best = { id: k.id, n };
    }
    if (best) plan.to = `c:${best.id}`;
  }
  const who = plan.to ? await recipientOf(plan.to) : null;
  const weak: Weak[] = who?.kind === "c" && draftable ? (await classWeakness(who.students)).filter((w) => knownCode.has(w.code)).slice(0, 8) : [];
  const drafted = weak.length > 0 && !one(sp, "dr") && plan.codes.length === 0 && plan.nos.length === 0;
  if (drafted) {
    const top = weak.slice(0, 5);
    plan.codes = top.map((w) => w.code);
    plan.wc = new Map(top.filter((w) => w.cause && !w.cause.startsWith("g:")).map((w) => [w.code, w.cause] as [string, string]));
  }
  // 반 약점의 원인 후보는 그 유형이 아직 골라져 있을 때만 이어 간다
  for (const c of [...plan.wc.keys()]) if (!plan.codes.includes(c)) plan.wc.delete(c);
  // 섞는 씨앗: 처음엔 고른 유형에서 정하고, '다시 섞기'로만 바뀐다 — 미리보기와 만든 학습지가 같은 순서
  if (!one(sp, "seed")) plan.seed = ([...(plan.codes.join("") + plan.nos.join(""))].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7) || 1);
  if (one(sp, "reseed")) plan.seed = ((plan.seed * 7919) % 99991) + 1;
  const picked = new Set(plan.codes);
  const built = await buildPicks(plan, who);
  // 배치 칸은 한 유형에 두 문항 이상일 때만
  const canLay = built.picks.length > new Set(built.picks.map((p) => p.code)).size;
  // 오답학습지 — 학생 한 명의 학습지·교재 숙제에서 틀린 문제로
  const wsrc = plan.wrong && who?.kind === "s" ? await wrongSource(plan.wrong, who.id) : null;
  const items = await sheetItems(built.picks);
  // 유형을 고르기 전에는 형태만 보이도록 견본 문항으로 그린다(원장 요청 12-11).
  const sample = items.length === 0 && plan.codes.length === 0 && plan.nos.length === 0 && !plan.wrong;
  const shown = sample ? sampleItems(plan.form) : items;

  // 마스트헤드 문안 — 폼을 바꾸면 그 폼의 기본 문안으로
  const sameForm = one(sp, "mf") === plan.form;
  // 머리 문안의 단원·성격: 실제로 담긴 문항의 유형에서(번호로 고른 책 문항도 유형이 있다)
  const mastCodes = [...new Set(items.length ? items.map((i) => i.group ?? "").filter(Boolean) : plan.codes)];
  const character = characterOf({ wrong: !!wsrc, origin: plan.origin, order: plan.order, codes: mastCodes });
  const d = mastDefaults(plan.form, shown.length || 6, plan.head, { codes: mastCodes, character });
  // 고친 문안만 이어받는다. 자동 문안(문항 수가 든 것)은 지금 문항 수로 다시.
  const kept = (f: "word_a" | "word_b" | "lead" | "stanza" | "spine" | "note") => {
    const v = one(sp, f);
    return sameForm && v && !isAutoMast(plan.form, f, v) ? v : "";
  };
  const firstUnit = catalog.find((u) => u.types.some((t) => picked.has(t.code)))?.unit ?? "";
  const mast = {
    word_a: kept("word_a") || d.word_a,
    word_b: kept("word_b") || d.word_b,
    lead: kept("lead") || d.lead,
    stanza: kept("stanza") || d.stanza,
    spine: hasSpine(plan.form, plan.head) ? kept("spine") || d.spine : "",
    category: sameForm && one(sp, "category") ? one(sp, "category") : wsrc ? `오답 · ${wsrc.label}` : firstUnit ? `${plan.course} · ${firstUnit.replace(/^\d+\s*/, "")}` : "",
    note: kept("note") || formNote(plan.form, shown.length, plan.form === "essay" ? shown.reduce((a, b) => a + (b.points ?? 0), 0) || undefined : undefined) + (plan.form === "rebuild" || wsrc ? "" : orderNote(plan.order, plan.time)),
  };
  const pal = one(sp, "palette") || "snow";
  // 맨 뒷면 말씀: 미리보기는 고른 유형으로 한 구절. 만든 학습지는 그 학습지 id 로 정해져 다시 내려받아도 같다.
  const previewVerse = verseFor(plan.codes.join(",") || plan.form);
  const error = one(sp, "error");
  const typeName = new Map(catalog.flatMap((u) => u.types.map((t) => [t.code, t.name] as const)));
  const noBody = items.filter((i) => !i.body).length;
  // 헤더 date 칸에 적는 날짜 — 처음엔 오늘, 고르면 그 날, '적지 않음'이면 비움
  const today = kstDay(new Date().toISOString());
  const wdate = one(sp, "nodate") ? "" : /^\d{4}-\d{2}-\d{2}$/.test(one(sp, "wdate")) ? one(sp, "wdate") : today;
  const sheetMast = { ...mast, date: wdate, title: `${FORMS[plan.form].label} · 학습지 다음 번호`, name: who?.kind === "s" ? who.name : "", total: shown.length };

  return (
    <div className="p-desk">
      <main className="p-main" style={{ gap: 28 }}>
        <Mast word="worksheets" title="학습지 만들기" note={`파라 학습지 패밀리 · 네 폼 · 팔레트 ${PICKABLE.length}`} />
        {error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{error}</p>}

        <LiveBuilder
          action={base}
          mast={mast}
          tools={
            <div className="ws-pick">
              <div className="ws-tool">
                <span className="ws-tl">폼</span>
                <div className="ws-tseg">
                  {(Object.keys(FORMS) as Form[]).filter((f) => !(plan.wrong && f === "rebuild")).map((f) => (
                    <label key={f} title={FORMS[f].sub}>
                      <input type="radio" form="ws-builder" name="form" value={f} defaultChecked={plan.form === f} />
                      {FORMS[f].label}
                    </label>
                  ))}
                </div>
              </div>
              {plan.form === "basic" && (
                <div className="ws-tool">
                  <span className="ws-tl">헤더</span>
                  <div className="ws-tseg">
                    <label title="먹과 정석 레드 · 종이 위를 가로지르는 헤더"><input type="radio" form="ws-builder" name="head" value="exam" defaultChecked={plan.head !== "color"} />기본</label>
                    <label title="왼쪽 단 첫 칸에 앉는 헤더 · 팔레트를 고를 수 있음"><input type="radio" form="ws-builder" name="head" value="color" defaultChecked={plan.head === "color"} />조색</label>
                  </div>
                </div>
              )}
              {plan.form === "basic" && (
                <div className="ws-tool">
                  <span className="ws-tl">나눔</span>
                  <div className="ws-tseg">
                    <label title="2단 × 3"><input type="radio" form="ws-builder" name="split" value="6" defaultChecked={plan.split !== 4} />6분할</label>
                    <label title="2단 × 2, 풀이 칸 넓게"><input type="radio" form="ws-builder" name="split" value="4" defaultChecked={plan.split === 4} />4분할</label>
                  </div>
                </div>
              )}
              <div className="ws-tool ws-tool-date">
                <span className="ws-tl">날짜</span>
                <input type="date" form="ws-builder" name="wdate" defaultValue={wdate || today} disabled={!wdate} aria-label="학습지에 적는 날짜" />
                <label className="ws-nodate"><input type="checkbox" form="ws-builder" name="nodate" value="1" defaultChecked={!wdate} />적지 않음</label>
              </div>
              {/* 원장 12-15: 기본 헤더(먹·레드)에는 색이 들지 않으니 팔레트는 조색 헤더일 때만 */}
              {plan.form === "basic" && plan.head === "exam" ? (
                <input type="hidden" form="ws-builder" name="palette" value={pal} />
              ) : (
              <div className="ws-tool ws-tool-pal">
                <span className="ws-tl">팔레트</span>
                <div className="ws-pal">
                  <div className="ws-moods">
                    {MOODS.map((m) => {
                      const ps = PICKABLE.filter((p) => p.mood === m.key);
                      if (!ps.length) return null;
                      return (
                        <div key={m.key} className="ws-mood" data-mood={m.key}>
                          <span className="ws-mood-h">{m.label}</span>
                          <div className="ws-chips">
                            {ps.map((p) => (
                              <label key={p.id} title={`${p.name} · ${p.note}`}>
                                <input type="radio" form="ws-builder" name="palette" value={p.id} defaultChecked={pal === p.id} aria-label={p.name} />
                                <span className="ws-chip" style={{ "--c-ink": p.ink, "--c-a": p.accent, "--c-m": p.moss, "--c-t": p.tint } as CSSProperties} />
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="ws-palname"><b>{palette(pal).name}</b>{palette(pal).note}</p>
                </div>
              </div>
              )}
            </div>
          }
          preview={
            plan.codes.length > 0 || plan.nos.length > 0 || plan.wrong ? (
              <section className="p-stack" style={{ gap: 14 }}>
            <div className="p-section-head">
              <h2 className="p-h2">미리보기</h2>
              <span className="p-note">
                {built.picks.length}문항{who ? ` · ${who.name}` : " · 출제 대상 고르기 전"}
                {noBody ? ` · 본문 없는 ${noBody}문항은 교재 번호로 찍힘` : ""}
              </span>
            </div>
            {built.note && <p className="p-note" style={{ color: "var(--wood)" }}>{built.note}</p>}
            {built.missing.length > 0 && (
              <div className="p-glass p-stack" style={{ gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>쌍둥이 없음 · 책 번호로 냄</span>
                {built.missing.map((c) => {
                  const t = built.bookTasks.find((b) => b.code === c);
                  return (
                    <span key={c} className="p-note">
                      {c} {typeName.get(c)} · {t ? `${t.from}~${t.to} (${t.count}문항)` : plan.book ? "고른 책에 이 유형 번호가 없습니다" : "책을 고르면 번호 범위로 냅니다"}
                    </span>
                  );
                })}
              </div>
            )}

            <form action={createWorksheetAction} className="ws-row ws-go">
              <input type="hidden" name="back" value={`${base}?${new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (k === "error" || k === "sent" ? [] : (Array.isArray(v) ? v : [v ?? ""]).map((x) => [k, x])))).toString()}`} />
              {plan.split && <input type="hidden" name="split" value={plan.split} />}
              {plan.head && <input type="hidden" name="head" value={plan.head} />}
              {(["course", "origin", "src", "form", "source", "per", "order", "to", "book", "wrong", "way", "cap"] as const).map((k) => <input key={k} type="hidden" name={k} value={String(plan[k])} />)}
              <input type="hidden" name="seed" value={plan.seed} />
              {plan.codes.map((c) => <input key={c} type="hidden" name="code" value={c} />)}
              {plan.steps.map((n) => <input key={n} type="hidden" name="step" value={n} />)}
              {[...plan.wc].map(([c, k]) => <input key={`wc${c}`} type="hidden" name="wc" value={`${c}:${k}`} />)}
              {byNo && (
                <>
                  {plan.nos.map((n) => <input key={`no${n}`} type="hidden" name="no" value={n} />)}
                  <input type="hidden" name="by" value="no" />
                  <input type="hidden" name="keep" value={plan.keep ? "1" : "0"} />
                  <input type="hidden" name="tw" value={plan.tw} />
                  <input type="hidden" name="qt" value={plan.qt} />
                  {plan.fresh && <input type="hidden" name="fresh" value="1" />}
                </>
              )}
              {twinCounts && plan.counts.map((c, n) => <input key={`n${n}`} type="hidden" name={`n${n}`} value={c} />)}
              <input type="hidden" name="palette" value={pal} />
              <input type="hidden" name="sheet_date" value={wdate} />
              {Object.entries(mast).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <label className="p-field" style={{ width: 160 }}>
                마감 (선택 · 비우면 마감 없음)
                <input type="date" name="due" />
              </label>
              <button className="p-btn p-btn-ember" name="mode" value="assign" disabled={!who || (built.picks.length === 0 && built.bookTasks.length === 0)}>
                학습지 만들기{who ? ` · ${who.name}에게` : ""}
              </button>
            </form>

            {items.length > 0 && (
              <div className="ws-preview">
                <Sheet form={plan.form} split={plan.split} head={plan.head} paletteId={pal} items={items} mast={sheetMast} verse={previewVerse} />
              </div>
            )}
          </section>
            ) : (
              <section className="p-stack" style={{ gap: 14 }}>
                <div className="p-section-head">
                  <h2 className="p-h2">견본</h2>
                  <span className="p-note">{FORMS[plan.form].label} · 견본 문항</span>
                </div>
                <div className="ws-preview">
                  <Sheet form={plan.form} split={plan.split} head={plan.head} paletteId={pal} items={shown} mast={sheetMast} verse={previewVerse} />
                </div>
              </section>
            )
          }
        >
          <input type="hidden" name="seed" value={plan.seed} />
          <input type="hidden" name="mf" value={plan.form} />
          {weak.length ? <input type="hidden" name="dr" value="1" /> : null}
          {[...plan.wc].map(([c, k]) => <input key={`wc${c}`} type="hidden" name="wc" value={`${c}:${k}`} />)}

          {weak.length && who ? (
            <section className="ws-step ws-weak">
              <h2 className="ws-h"><b>반</b>{who.name} 약점<span>최근 7일 · 처음 답이 틀린 유형</span></h2>
              <ol className="ws-weak-list">
                {weak.map((w) => (
                  <li key={w.code} data-in={picked.has(w.code) ? "" : undefined}>
                    <code>{w.code}</code>
                    <span>{typeNameOf.get(w.code) ?? ""}</span>
                    <em>{w.students}명 · {w.wrongs}문항</em>
                    {w.causeName ? <small>원인 후보 · {w.causeName} {w.causeN}</small> : null}
                  </li>
                ))}
              </ol>
              <p className="p-note">
                {drafted ? `위 ${Math.min(5, weak.length)}유형으로 초안을 채웠습니다. 쌍둥이는 원인 후보의 함정이 든 것부터 고릅니다. 아래에서 고치면 그대로 따라갑니다.` : "초안에서 고친 상태입니다."}{" "}
                <Link href={`${base}?to=c:${who.id}&dr=1`} style={{ color: "var(--wood)" }}>비우고 처음부터</Link>
                {classes.filter((k) => k.id !== who.id).length ? " · 다른 반 초안: " : ""}
                {classes.filter((k) => k.id !== who.id).slice(0, 6).map((k, i) => (
                  <span key={k.id}>{i ? " · " : ""}<Link href={`${base}?to=c:${k.id}`} style={{ color: "var(--wood)" }}>{k.name}</Link></span>
                ))}
              </p>
            </section>
          ) : null}

          {plan.wrong ? (
          <>
          <input type="hidden" name="wrong" value={plan.wrong} />
          <input type="hidden" name="to" value={plan.to} />
          <section className="ws-step ws-step-origin">
            <h2 className="ws-h"><b>00</b>오답학습지<span>{who?.name ?? ""}</span></h2>
            {wsrc ? (
              <p className="ws-wrong-src"><b>{wsrc.label}</b>채점한 {wsrc.decided}문항 가운데 틀린 문제 <em>{wsrc.wrong.length}</em>개</p>
            ) : (
              <p className="p-note">출처를 찾지 못했습니다. 학생 › 학습지나 교재 탭에서 다시 엽니다.</p>
            )}
            {wsrc && wsrc.wrong.length > 0 ? (
              <ul className="ws-wrong-list">
                {wsrc.wrong.map((w) => (
                  <li key={w.id}><b>{w.no}</b><code>{w.code}</code><span>{typeName.get(w.code) ?? ""}</span></li>
                ))}
              </ul>
            ) : null}
            <p className="p-note">틀린 문제는 처음 놓은 답이 틀린 문항입니다. 정답률과 같은 기준입니다. <Link href={base} style={{ color: "var(--wood)" }}>보통 학습지 만들기로 →</Link></p>
          </section>

          <section className="ws-step">
            <h2 className="ws-h"><b>01</b>출제 방식</h2>
            <div className="ws-ways">
              {WAYS.map((w) => (
                <label key={w.key}>
                  <input type="radio" name="way" value={w.key} defaultChecked={plan.way === w.key} />
                  <b>{w.label}</b>
                  <span>{w.sub}</span>
                </label>
              ))}
            </div>
            {plan.way !== "same" ? (
              <div className="ws-steps">
                {[0, 1, 2, 3].map((n) => (
                  <label key={n}>
                    <input type="checkbox" name="step" value={n} defaultChecked={plan.steps.includes(n)} />
                    <b>STEP {n}</b>
                    <span>{STEP_TAG[n]}</span>
                  </label>
                ))}
              </div>
            ) : null}
            <p className="p-note">
              {plan.way === "same"
                ? "틀린 문제를 그대로 다시 냅니다."
                : "틀린 문제와 같은 유형의 쌍둥이를 고른 단계마다 하나씩 붙입니다. 숫자만 바꾼 쌍둥이가 STEP 0입니다. 쌍둥이가 없는 유형은 틀린 문제로 대신합니다."}
            </p>
            <div className="ws-row">
              <label className="ws-per">
                유형별 최대
                <select name="cap" defaultValue={String(plan.cap)} className="ws-cap">
                  <option value="0">제한 없음</option>
                  {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                문항
              </label>
            </div>
            <div className="ws-row">
              <span className="p-label">순서</span>
              <div className="p-segs">
                <label><input type="radio" name="order" value="type" defaultChecked={plan.order === "type"} />틀린 순서</label>
                <label><input type="radio" name="order" value="mix" defaultChecked={plan.order === "mix"} />섞기</label>
              </div>
              {plan.order === "mix" && <button className="p-btn-wood p-btn" name="reseed" value="1">다시 섞기</button>}
            </div>
          </section>
          </>
          ) : (
          <>
          <section className="ws-step ws-step-origin">
            <h2 className="ws-h"><b>00</b>과정과 출처<span>{schoolOf(plan.course) ? SCHOOL_LABEL[schoolOf(plan.course)!] : ""} · {plan.course}</span></h2>
            <label className="p-field">
              과정
              <select name="course" defaultValue={plan.course}>
                {(["중", "고"] as const).map((k) => (
                  <optgroup key={k} label={SCHOOL_LABEL[k]}>
                    {COURSES.filter((c) => c.school === k).map((c) => (
                      <option key={c.name} value={c.name}>{c.name}{haveCourse.has(c.name) || c.name === plan.course ? "" : " · 아직 자료 없음"}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="p-segs ws-origin">
              {ORIGINS.map((o) => (
                <label key={o} aria-disabled={plan.form === "rebuild" && o !== "unit" ? "true" : undefined}>
                  <input type="radio" name="origin" value={o} defaultChecked={plan.origin === o} disabled={plan.form === "rebuild" && o !== "unit"} />
                  {ORIGIN_LABEL[o]}
                </label>
              ))}
            </div>
            {fromBook ? (
              <label className="p-field">
                {plan.origin === "own" ? "자체교재" : "시중교재"}
                <select name="src" defaultValue={srcBook?.id ?? ""} key={`${plan.course}-${plan.origin}`}>
                  <option value="">책 고르기</option>
                  {shelfOf(plan.origin as "own" | "market").map((b) => (
                    <option key={b.id} value={b.id}>{b.title} · {volumeOf(b)}{b.layer && b.layer !== b.title ? ` · ${b.layer}` : ""}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <p className="p-note">
              {plan.origin === "unit"
                ? "유형 체계에서 고르고, 쌍둥이 은행에서 채웁니다."
                : plan.origin === "own"
                  ? "고른 책에 든 유형만 보이고, 그 책 문항으로 채웁니다."
                  : plan.origin === "market"
                    ? "시중교재는 본문을 저장하지 않아, 고른 번호·유형의 쌍둥이로 채웁니다."
                    : "기출문제 자리입니다. 학교 기출이 들어오면 학교·연도·범위로 고릅니다."}
            </p>
            {plan.form === "rebuild" ? (
              <p className="p-note" style={{ color: "var(--wood)" }}>
                리빌드는 그 학생이 두 번 놓친 문항 위에 쌍둥이를 쌓는 폼이라 단원 과정으로만 만듭니다. 자체교재·시중교재는 오른쪽 위 폼에서 기본형·서술형·연산형을 고르면 열립니다.
              </p>
            ) : null}
          </section>

          {plan.origin === "exam" ? (
            <section className="ws-step ws-step-types">
              <div className="p-empty">
                <span>아직 들어온 기출이 없습니다</span>
                <span className="p-note">파라 규격으로 조판한 학교 기출을 넣으면 여기서 바로 학습지를 만듭니다.</span>
              </div>
            </section>
          ) : (
          <section className="ws-step ws-step-types">
            {fromBook && srcBook ? (
              <div className="p-segs ws-by">
                <label><input type="radio" name="by" value="no" defaultChecked={plan.by === "no"} />번호로</label>
                <label><input type="radio" name="by" value="type" defaultChecked={plan.by === "type"} />유형으로</label>
              </div>
            ) : null}
            {byNo && srcBook ? (
              <>
                <h2 className="ws-h"><b>01</b>{numbers.some((u) => u.paged) ? "쪽 · 번호 고르기" : "번호 고르기"}<span>{pickedNo.size ? `${pickedNo.size} 고름` : `${srcBook.title} · ${numbers.reduce((n, u) => n + u.groups.reduce((m, g) => m + g.items.length, 0), 0)}문항`}</span></h2>
                <div className="ws-twinbar">
                  <span className="p-label">고른 문항마다</span>
                  <label className="ws-per">
                    쌍둥이
                    <input type="number" name="tw" min={srcBook.kind === "market" ? 1 : 0} max={3} defaultValue={plan.tw} className="ws-num" aria-label="고른 문항마다 쌍둥이 수" />
                    개
                  </label>
                  {srcBook.kind === "market" ? (
                    <span className="p-note">시중교재는 쌍둥이만 들어갑니다</span>
                  ) : (
                    <div className="p-segs">
                      <label><input type="radio" name="keep" value="1" defaultChecked={plan.keep} />원문항 넣기</label>
                      <label><input type="radio" name="keep" value="0" defaultChecked={!plan.keep} />원문항 빼기</label>
                    </div>
                  )}
                </div>
                <div className="ws-units ws-book" data-grp="">
                  {numbers.map((u) => {
                    const inUnit = u.groups.reduce((n, g) => n + g.items.filter((i) => pickedNo.has(i.seq)).length, 0);
                    const total = u.groups.reduce((n, g) => n + g.items.length, 0);
                    return (
                      <details key={u.unit} open={inUnit > 0} data-grp="">
                        <summary>
                          <b>{u.unit.match(/^\d+/)?.[0] ?? ""}</b>
                          <span>{u.unit.replace(/^\d+\s*/, "")}</span>
                          {inUnit ? <em>{inUnit}</em> : <i />}
                          <small>{total}</small>
                        </summary>
                        <div className="ws-grp-unit">
                          <GroupToggle all={inUnit === total} label={["단원 전체 선택", "단원 선택 해제"]} />
                        </div>
                        {u.groups.map((g) => {
                          const n = g.items.filter((i) => pickedNo.has(i.seq)).length;
                          return (
                            <div key={g.label} className="ws-grp" data-grp="">
                              <div className="ws-grp-h">
                                <b>{g.label}</b>
                                {g.sub ? <small>{g.sub}</small> : null}
                                <span>{n ? `${n} / ${g.items.length}` : g.items.length}</span>
                                <GroupToggle all={n === g.items.length} />
                              </div>
                              <div className="ws-nos">
                                {g.items.map((i) => (
                                  <label key={i.seq} className="ws-nocard">
                                    <input type="checkbox" name="no" value={i.seq} defaultChecked={pickedNo.has(i.seq)} />
                                    <b>{i.no}</b>
                                    <span className="ws-no-type">{typeNameOf.get(i.code) ?? i.code}</span>
                                    {i.body ? <span className="ws-no-body" dangerouslySetInnerHTML={{ __html: mathText(i.body.length > 90 ? `${i.body.slice(0, 90)}…` : i.body) }} /> : null}
                                  </label>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </details>
                    );
                  })}
                  {numbers.length ? (
                    <div className="ws-grp-every">
                      <GroupToggle all={numbers.every((u) => u.groups.every((g) => g.items.every((i) => pickedNo.has(i.seq))))} label={["모든 번호 전체 선택", "모든 번호 선택 해제"]} />
                    </div>
                  ) : (
                    <p className="p-note">이 책에는 아직 문항 번호가 없습니다.</p>
                  )}
                </div>
                <p className="p-note">{srcBook.kind === "market" ? "시중교재는 본문을 저장하지 않아 번호와 유형만 보입니다. 학습지에는 고른 문항의 쌍둥이가 들어갑니다." : "본문이 들어온 문항은 첫 줄이 함께 보입니다."}{numbers.some((u) => u.paged) ? "" : " 쪽 정보가 들어오면 쪽 단위로 바뀝니다."}</p>
              </>
            ) : (
            <>
            <h2 className="ws-h"><b>01</b>유형 고르기<span>{picked.size ? `${picked.size} 고름` : srcBook ? `${srcBook.title} · ${units.reduce((n, u) => n + u.types.length, 0)}유형` : ""}</span></h2>
            {fromBook && !srcBook ? (
              <p className="p-note">{shelf.some((b) => b.kind === plan.origin) ? "위에서 책을 고르면 그 책에 든 유형이 단원별로 나옵니다." : `${plan.course}에는 아직 들어온 ${plan.origin === "own" ? "자체교재" : "시중교재"}가 없습니다.`}</p>
            ) : !fromBook && units.length === 0 ? (
              <p className="p-note">{plan.course} 유형 체계는 아직 없습니다. 교재 정답과 유형이 들어오면 여기에 단원별로 나옵니다.</p>
            ) : null}
            {(fromBook && !srcBook) || units.length === 0 ? null : (
            <div className="ws-units">
              {units.map((u) => {
                const on = u.types.some((t) => picked.has(t.code));
                return (
                  <details key={u.unit} open={on}>
                    <summary>
                      <b>{u.unit.match(/^\d+/)?.[0] ?? ""}</b>
                      <span>{u.unit.replace(/^\d+\s*/, "")}</span>
                      {on ? <em>{u.types.filter((t) => picked.has(t.code)).length}</em> : <i />}
                      <small>{u.types.length}</small>
                    </summary>
                    <div className="ws-types">
                      {u.types.map((t) => {
                        const seeds = t.twins.reduce((a, b) => a + b, 0);
                        return (
                          <label key={t.code} className="ws-type">
                            <input type="checkbox" name="code" value={t.code} defaultChecked={picked.has(t.code)} />
                            <code>{t.code}</code>
                            <span>
                              {t.name}
                              {inBook ? (
                                <span className="ws-seed">이 책 {inBook.get(t.code)}문항</span>
                              ) : (
                                <span className="ws-seed" data-none={seeds === 0 ? "" : undefined}>
                                  {seeds ? `쌍둥이 ${t.twins.join("·")}` : "쌍둥이 없음 · 책 번호로"}
                                </span>
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </details>
                );
              })}
            </div>
            )}
            {!fromBook ? <p className="p-note">쌍둥이 4·3·2·2 는 STEP 0·1·2·3 에 준비된 쌍둥이 수. 고른 STEP에 쌍둥이가 없는 유형이 생기면 02에 그 유형을 채울 교재 칸이 나타납니다.</p> : null}
            </>
            )}
          </section>
          )}

          <section className="ws-step">
            <h2 className="ws-h"><b>02</b>출제 대상</h2>
            <label className="p-field">
              반 · 학생
              <select name="to" defaultValue={plan.to}>
                <option value="" disabled>반이나 학생 고르기</option>
                <optgroup label="반">
                  {classes.map((k) => <option key={k.id} value={`c:${k.id}`}>{k.name}</option>)}
                </optgroup>
                <optgroup label="학생">
                  {students.map((s) => (
                    <option key={s.id} value={`s:${s.id}`}>
                      {s.name} · {s.login_id}{classOf.get(s.id) && className.get(classOf.get(s.id)!) ? ` · ${className.get(classOf.get(s.id)!)}` : ""}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            {plan.origin === "unit" && (built.missing.length > 0 || plan.book) ? (
              <label className="p-field">
                쌍둥이 없는 유형을 채울 교재
                <select name="book" defaultValue={plan.book}>
                  <option value="">채우지 않음</option>
                  {shelfOf("market").map((b) => (
                    <option key={b.id} value={b.id}>{b.title} · {volumeOf(b)}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <p className="p-note ws-lines">
              <span>반 출제 · 반 학생 모두의 「오늘」에 같은 학습지</span>
              <span>쌍둥이 고르기 · 아직 안 푼 문항 먼저, 모자랄 때만 이미 푼 문항</span>
            </p>
          </section>

          {plan.origin === "exam" ? null : (
          <section className="ws-step">
            <h2 className="ws-h"><b>03</b>문항과 단계</h2>
            <div className="ws-row">
              <span className="p-label">문항</span>
              {plan.origin === "market" ? (
                <span className="p-note">쌍둥이 은행에서 · {srcBook ? srcBook.title : "고른 책"}의 {byNo ? "번호" : "유형"}로</span>
              ) : fromBook ? (
                <span className="p-note">{srcBook ? srcBook.title : "고른 책"}에서</span>
              ) : (
                <span className="p-note">쌍둥이 은행에서 · 자체교재 원문항은 맨 위 출처에서 자체교재를 고르세요</span>
              )}
              {byNo ? (
                <span className="ws-per">학습지 문제 수 <b className="ws-total">{built.picks.length}</b></span>
              ) : twinCounts ? (
                <span className="ws-per">
                  유형마다 <b className="ws-total">{perType}</b>문항
                  <span className="p-note">{plan.counts.flatMap((c, n) => (c ? [`STEP ${n}에서 ${c}`] : [])).join(" · ")}</span>
                </span>
              ) : (
                <label className="ws-per">
                  유형마다
                  <input type="number" name="per" min={1} max={6} defaultValue={plan.per} className="ws-num" />
                  문항
                </label>
              )}
            </div>
            {byNo ? (
              <div className="ws-bookopts">
                <div className="ws-row">
                  <span className="p-label">문제 타입</span>
                  <div className="p-segs">
                    <label><input type="radio" name="qt" value="all" defaultChecked={plan.qt === "all"} />전체</label>
                    <label><input type="radio" name="qt" value="mc" defaultChecked={plan.qt === "mc"} />객관식</label>
                    <label><input type="radio" name="qt" value="sa" defaultChecked={plan.qt === "sa"} />주관식</label>
                  </div>
                </div>
                <div className="ws-row">
                  <label className="p-check"><input type="checkbox" name="fresh" value="1" defaultChecked={plan.fresh} /><span>출제 대상이 이미 푼 문제 빼기 (모자라도 넣지 않음)</span></label>
                  <label className="ws-per">
                    유형별 최대
                    <select name="cap" defaultValue={String(plan.cap)} className="ws-cap">
                      <option value="0">제한 없음</option>
                      {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    문항
                  </label>
                </div>
              </div>
            ) : twinCounts ? (
            <div className="ws-steps ws-steps-n">
              {[0, 1, 2, 3].map((n) => (
                <label key={n} className={plan.counts[n] ? "on" : undefined}>
                  <b>STEP {n}</b>
                  <span>{STEP_TAG[n]}</span>
                  <input type="number" name={`n${n}`} min={0} max={4} defaultValue={plan.counts[n]} className="ws-num" aria-label={`STEP ${n} 문항 수`} />
                </label>
              ))}
            </div>
            ) : !fromBook && plan.form === "rebuild" ? (
            <div className="ws-steps">
              {[0, 1, 2, 3].map((n) => (
                <label key={n}>
                  <input type="checkbox" name="step" value={n} defaultChecked={plan.steps.includes(n)} />
                  <b>STEP {n}</b>
                  <span>{STEP_TAG[n]}</span>
                </label>
              ))}
            </div>
            ) : null}
            <div className="ws-row">
              <span className="p-label">순서</span>
              <div className="p-segs">
                <label title="절차 익히기"><input type="radio" name="order" value="type" defaultChecked={plan.order === "type"} />유형순</label>
                <label title="도구 고르기 연습 · 소단원 차례는 그대로"><input type="radio" name="order" value="mix" defaultChecked={plan.order === "mix"} />단원 안 섞기</label>
                <label title="실전 연습 · 소단원을 넘나들며"><input type="radio" name="order" value="mixall" defaultChecked={plan.order === "mixall"} />넘나들며 섞기</label>
              </div>
              {plan.order !== "type" && <button className="p-btn-wood p-btn" name="reseed" value="1">다시 섞기</button>}
              {plan.order === "mixall" && (
                <label className="ws-per">
                  시간
                  <input type="number" name="time" min={0} max={180} step={5} defaultValue={plan.time || ""} placeholder="없음" className="ws-cap" />
                  분
                </label>
              )}
            </div>
            {canLay && (
              <div className="ws-row">
                <span className="p-label">배치</span>
                <div className="p-segs">
                  <label title="같은 문제의 쌍둥이를 나란히 · 수업 중 설명용"><input type="radio" name="lay" value="near" defaultChecked={plan.lay === "near"} />붙여 두기</label>
                  <label title={plan.order === "type" ? "유형 안에서 떼어 놓기 · 숙제·재시험용" : "떼어 놓아 간격을 두기 · 숙제·재시험용"}><input type="radio" name="lay" value="far" defaultChecked={plan.lay === "far"} />흩어 두기</label>
                </div>
              </div>
            )}
            {plan.order !== "type" && <p className="p-note">섞은 문제지에는 유형 이름이 나오지 않습니다. 선생님용 해설은 유형 순서로, 문제지 번호를 함께 적습니다. 섞어 풀면 처음 점수가 내려가는 것이 정상입니다.</p>}
            {!fromBook ? <p className="p-note">리빌드는 학생 한 명에게만: 그 학생이 두 번 놓친 문항이 ORIGIN, 그 위로 STEP 0·1·2.</p> : null}
          </section>
          )}

          </>
          )}

          <details className="ws-step ws-more">
            <summary className="ws-h"><b>04</b>헤더 문안<span>이 학습지에서만 · 펼치기</span></summary>
            <div className="p-grid2">
              <label className="p-field">큰 낱말<input name="word_a" defaultValue={mast.word_a} /></label>
              <label className="p-field">두 번째 낱말<input name="word_b" defaultValue={mast.word_b} /></label>
              <label className="p-field">한 줄 (줄바꿈은 |)<input name="lead" defaultValue={mast.lead} /></label>
              <label className="p-field">작은 글 (줄바꿈 |, 둘째 낱말 밑은 || 뒤에)<input name="stanza" defaultValue={mast.stanza} /></label>
              {hasSpine(plan.form, plan.head) && <label className="p-field">세로 한 줄 (정석 레드로 찍힘)<input name="spine" defaultValue={mast.spine} /></label>}
              <label className="p-field">category<input name="category" defaultValue={mast.category} /></label>
              <label className="p-field">note<input name="note" defaultValue={mast.note} /></label>
            </div>
          </details>

        </LiveBuilder>

        {(recent ?? []).length > 0 && (
          <section className="p-stack" style={{ gap: 8 }}>
            <h2 className="ws-h">최근 학습지</h2>
            <table className="p-table p-table-tight">
              <tbody>
                {((recent ?? []) as { id: string; no: number; form: Form; created_at: string; for_label: string; category: string }[]).map((w) => (
                  <tr key={w.id}>
                    <th scope="row" className="p-mono"><Link href={`${base}/${w.id}`}>학습지 {wsNo(w.no)}</Link></th>
                    <td>{FORMS[w.form]?.label}</td>
                    <td className="p-muted">{w.category}</td>
                    <td>{w.for_label || <span className="p-muted">반 · 인쇄</span>}</td>
                    <td className="p-muted p-mono">{w.created_at.slice(5, 10).replace("-", ".")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}

