import Link from "next/link";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Me } from "@/lib/platform/session";
import LiveBuilder from "./LiveBuilder";
import { FORMS, STEP_TAG, formNote, isAutoMast, mastDefaults, wsNo, type Form } from "@/lib/platform/worksheet";
import { PICKABLE, palette } from "@/lib/platform/palettes";
import { buildPicks, readPlan, recipientOf, sheetItems, typeCatalog } from "@/lib/platform/worksheetData";
import { classesOf } from "@/lib/platform/board";
import Sheet from "./Sheet";
import { createWorksheetAction } from "@/app/(platform)/d/worksheets/actions";

// 학습지 만들기 — 왼쪽: 01 유형 · 02 받는 사람 · 03 문항과 단계 · 머리 문안. 오른쪽: 폼·나눔·팔레트를 미리보기 바로 위에.
// 고르는 동안은 주소(GET)로만 움직이고, 만들 때 한 번 서버 액션으로 보낸다.

type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined)) ?? "";

export default async function Builder({ me, sp, base }: { me: Me; sp: SP; base: string }) {
  const admin = createSupabaseAdmin();
  const teacher = me.role === "teacher";
  const mineClasses = teacher ? await classesOf(me.id) : null;

  const [catalog, { data: classesRaw }, { data: studentsRaw }, { data: details }, { data: books }, { data: recent }] = await Promise.all([
    typeCatalog(),
    admin.from("classes").select("id, name").order("name"),
    admin.from("profiles").select("id, name, login_id").eq("role", "student").eq("status", "active").order("login_id"),
    admin.from("student_details").select("student_id, class_id"),
    admin.from("textbooks").select("id, title, part").eq("kind", "market").order("title"),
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

  const plan = readPlan(sp);
  // 섞는 씨앗: 처음엔 고른 유형에서 정하고, '다시 섞기'로만 바뀐다 — 미리보기와 만든 학습지가 같은 순서
  if (!one(sp, "seed")) plan.seed = ([...plan.codes.join("")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7) || 1);
  if (one(sp, "reseed")) plan.seed = ((plan.seed * 7919) % 99991) + 1;
  const picked = new Set(plan.codes);
  const who = plan.to ? await recipientOf(plan.to) : null;
  const built = await buildPicks(plan, who);
  const items = await sheetItems(built.picks);

  // 마스트헤드 문안 — 폼을 바꾸면 그 폼의 기본 문안으로
  const sameForm = one(sp, "mf") === plan.form;
  const d = mastDefaults(plan.form, items.length || 6, plan.head);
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
    spine: plan.head === "exam" ? kept("spine") || d.spine : "",
    category: sameForm && one(sp, "category") ? one(sp, "category") : firstUnit ? `공통수학1 · ${firstUnit.replace(/^\d+\s*/, "")}` : "",
    note: kept("note") || formNote(plan.form, items.length, plan.form === "essay" ? items.reduce((a, b) => a + (b.points ?? 0), 0) || undefined : undefined),
  };
  const pal = one(sp, "palette") || "snow";
  const error = one(sp, "error");
  const typeName = new Map(catalog.flatMap((u) => u.types.map((t) => [t.code, t.name] as const)));
  const noBody = items.filter((i) => !i.body).length;

  return (
    <div className="p-desk">
      <main className="p-main" style={{ gap: 28 }}>
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h1 className="p-title">학습지 만들기</h1>
          <span className="p-note">{`파라 학습지 패밀리 네 폼 · 팔레트 ${PICKABLE.length}`}</span>
        </div>
        {error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{error}</p>}

        <LiveBuilder
          action={base}
          mast={mast}
          tools={
            <div className="ws-tools">
              <div className="ws-tool">
                <span className="p-label">폼</span>
                <div className="ws-tseg">
                  {(Object.keys(FORMS) as Form[]).map((f) => (
                    <label key={f} title={FORMS[f].sub}>
                      <input type="radio" form="ws-builder" name="form" value={f} defaultChecked={plan.form === f} />
                      {FORMS[f].label}
                    </label>
                  ))}
                </div>
              </div>
              {plan.form === "basic" && (
                <div className="ws-tool">
                  <span className="p-label">머리</span>
                  <div className="ws-tseg">
                    <label title="학습지 패밀리 띠형"><input type="radio" form="ws-builder" name="head" value="family" defaultChecked={plan.head !== "exam"} />학습지</label>
                    <label title="원래 파라수학 기출 시험지 머리 v5"><input type="radio" form="ws-builder" name="head" value="exam" defaultChecked={plan.head === "exam"} />기출</label>
                  </div>
                </div>
              )}
              {plan.form === "basic" && (
                <div className="ws-tool">
                  <span className="p-label">나눔</span>
                  <div className="ws-tseg">
                    <label title="2단 × 3"><input type="radio" form="ws-builder" name="split" value="6" defaultChecked={plan.split !== 4} />6분할</label>
                    <label title="2단 × 2, 풀이 칸 넓게"><input type="radio" form="ws-builder" name="split" value="4" defaultChecked={plan.split === 4} />4분할</label>
                  </div>
                </div>
              )}
              <div className="ws-tool ws-tool-pal">
                <span className="p-label">팔레트</span>
                <div className="ws-chips">
                  {PICKABLE.map((p, i) => (
                    <label key={p.id} title={`${p.name} · ${p.note}`} data-gap={i > 0 && p.tone !== PICKABLE[i - 1].tone ? "" : undefined}>
                      <input type="radio" form="ws-builder" name="palette" value={p.id} defaultChecked={pal === p.id} aria-label={p.name} />
                      <span className="ws-chip">
                        <i style={{ background: p.ink }} />
                        <i style={{ background: p.accent }} />
                        <i style={{ background: p.moss }} />
                      </span>
                    </label>
                  ))}
                </div>
                <span className="ws-palname">{palette(pal).name}</span>
              </div>
            </div>
          }
          preview={
            plan.codes.length > 0 ? (
              <section className="p-stack" style={{ gap: 14 }}>
            <div className="p-section-head">
              <h2 className="p-h2">미리보기</h2>
              <span className="p-note">
                {built.picks.length}문항{who ? ` · ${who.name}` : " · 인쇄만"}
                {noBody ? ` · 본문 없는 ${noBody}문항은 교재 번호로 찍힘` : ""}
              </span>
            </div>
            {built.note && <p className="p-note" style={{ color: "var(--wood)" }}>{built.note}</p>}
            {built.missing.length > 0 && (
              <div className="p-glass p-stack" style={{ gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>씨앗 없음 · 책 번호로 냄</span>
                {built.missing.map((c) => {
                  const t = built.bookTasks.find((b) => b.code === c);
                  return (
                    <span key={c} className="p-note">
                      {c} {typeName.get(c)} — {t ? `${t.from}–${t.to} (${t.count}문항)` : plan.book ? "고른 책에 이 유형 번호가 없습니다" : "책을 고르면 번호 범위로 냅니다"}
                    </span>
                  );
                })}
              </div>
            )}

            <form action={createWorksheetAction} className="ws-row" style={{ gap: 12 }}>
              <input type="hidden" name="back" value={`${base}?${new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (k === "error" || k === "sent" ? [] : (Array.isArray(v) ? v : [v ?? ""]).map((x) => [k, x])))).toString()}`} />
              {plan.split && <input type="hidden" name="split" value={plan.split} />}
              {plan.head && <input type="hidden" name="head" value={plan.head} />}
              {(["form", "source", "per", "order", "to", "book"] as const).map((k) => <input key={k} type="hidden" name={k} value={String(plan[k])} />)}
              <input type="hidden" name="seed" value={plan.seed} />
              {plan.codes.map((c) => <input key={c} type="hidden" name="code" value={c} />)}
              {plan.steps.map((n) => <input key={n} type="hidden" name="step" value={n} />)}
              <input type="hidden" name="palette" value={pal} />
              {Object.entries(mast).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <label className="p-field" style={{ width: 160 }}>
                마감 (고르지 않아도 됨)
                <input type="date" name="due" />
              </label>
              <button className="p-btn p-btn-ember" name="mode" value="assign" disabled={!who || (built.picks.length === 0 && built.bookTasks.length === 0)}>
                학습지 만들기{who ? ` · ${who.name}에게` : ""}
              </button>
              <button className="p-btn p-btn-wood" style={{ height: 44 }} name="mode" value="pdf" disabled={built.picks.length === 0}>
                PDF만 받기 — 휴대폰 과제 없이
              </button>
            </form>

            {items.length > 0 && (
              <div className="ws-preview">
                <Sheet form={plan.form} split={plan.split} head={plan.head} paletteId={pal} items={items} mast={{ ...mast, title: `${FORMS[plan.form].label} · 학습지 다음 번호`, name: who?.kind === "s" ? who.name : "", total: items.length }} />
              </div>
            )}
          </section>
            ) : (
              <p className="p-note">왼쪽에서 유형을 고르면 여기에 학습지가 바로 그려집니다.</p>
            )
          }
        >
          <input type="hidden" name="seed" value={plan.seed} />
          <input type="hidden" name="mf" value={plan.form} />

          <section className="ws-step">
            <h2 className="p-kicker">01 유형 고르기</h2>
            <p className="p-note">숫자는 쌍둥이 씨앗 STEP 0·1·2·3 과 ELICIT 문항 수. 씨앗이 없는 유형은 받는 학생의 책 번호로 냅니다.</p>
            <div className="ws-units">
              {catalog.map((u) => {
                const on = u.types.some((t) => picked.has(t.code));
                return (
                  <details key={u.unit} open={on}>
                    <summary>
                      {u.unit}
                      <span className="p-muted"> · {u.types.length}유형{on ? ` · ${u.types.filter((t) => picked.has(t.code)).length} 고름` : ""}</span>
                    </summary>
                    <div className="ws-types">
                      {u.types.map((t) => {
                        const seeds = t.twins.reduce((a, b) => a + b, 0);
                        return (
                          <label key={t.code} className="p-check">
                            <input type="checkbox" name="code" value={t.code} defaultChecked={picked.has(t.code)} />
                            <span>
                              <span className="p-mono" style={{ fontSize: 12 }}>{t.code}</span> {t.name}
                              <span className="ws-seed" data-none={seeds === 0 ? "" : undefined}>
                                {seeds ? `씨앗 ${t.twins.join("·")}` : "씨앗 없음 · 책 번호로"}
                                {t.own ? ` · ELICIT ${t.own}` : ""}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>

          <section className="ws-step">
            <h2 className="p-kicker">02 받는 사람</h2>
            <label className="p-field">
              반이나 학생
              <select name="to" defaultValue={plan.to}>
                <option value="">— 인쇄만 (받는 사람 없음)</option>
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
            <label className="p-field">
              씨앗 없는 유형을 낼 책
              <select name="book" defaultValue={plan.book}>
                <option value="">— 내지 않음</option>
                {((books ?? []) as { id: string; title: string; part: string }[]).map((b) => (
                  <option key={b.id} value={b.id}>{b.title} · {b.part}</option>
                ))}
              </select>
            </label>
            <p className="p-note">반에 내면 반 학생 모두의 휴대폰 「오늘」에 같은 문항이 놓입니다. 이미 푼 문항은 뒤로 미룹니다.</p>
          </section>

          <section className="ws-step">
            <h2 className="p-kicker">03 문항과 단계</h2>
            <div className="ws-row">
              <span className="p-label">문항</span>
              <label className="p-check"><input type="radio" name="source" value="twin" defaultChecked={plan.source === "twin"} />쌍둥이</label>
              <label className="p-check"><input type="radio" name="source" value="own" defaultChecked={plan.source === "own"} />ELICIT 문항</label>
              <label className="p-check" style={{ alignItems: "center" }}>
                유형마다
                <input type="number" name="per" min={1} max={6} defaultValue={plan.per} className="ws-num" />
                문항
              </label>
            </div>
            <div className="ws-row">
              <span className="p-label">단계</span>
              {[0, 1, 2, 3].map((n) => (
                <label key={n} className="p-check">
                  <input type="checkbox" name="step" value={n} defaultChecked={plan.steps.includes(n)} />
                  STEP {n} {STEP_TAG[n]}
                </label>
              ))}
            </div>
            <div className="ws-row">
              <span className="p-label">순서</span>
              <label className="p-check"><input type="radio" name="order" value="type" defaultChecked={plan.order === "type"} />유형순</label>
              <label className="p-check"><input type="radio" name="order" value="mix" defaultChecked={plan.order === "mix"} />섞기</label>
              {plan.order === "mix" && <button className="p-btn-wood p-btn" name="reseed" value="1">다시 섞기</button>}
            </div>
            <p className="p-note">리빌드는 학생 한 명에게만: 그 학생이 두 번 놓친 문항이 ORIGIN, 그 위로 STEP 0·1·2.</p>
          </section>

          <section className="ws-step">
            <h2 className="p-kicker">머리 문안 — 이 학습지에서만</h2>
            <div className="p-grid2">
              <label className="p-field">큰 낱말<input name="word_a" defaultValue={mast.word_a} /></label>
              <label className="p-field">두 번째 낱말<input name="word_b" defaultValue={mast.word_b} /></label>
              <label className="p-field">한 줄 (줄바꿈은 |)<input name="lead" defaultValue={mast.lead} /></label>
              <label className="p-field">작은 글 (줄바꿈 |, 둘째 낱말 밑은 || 뒤에)<input name="stanza" defaultValue={mast.stanza} /></label>
              {plan.head === "exam" && <label className="p-field">세로 한 줄 (기출 머리)<input name="spine" defaultValue={mast.spine} /></label>}
              <label className="p-field">category<input name="category" defaultValue={mast.category} /></label>
              <label className="p-field">note<input name="note" defaultValue={mast.note} /></label>
            </div>
          </section>

        </LiveBuilder>

        {(recent ?? []).length > 0 && (
          <section className="p-stack" style={{ gap: 8 }}>
            <h2 className="p-h2">최근 학습지</h2>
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
