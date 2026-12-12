import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import { allRowsOr } from "@/lib/platform/allRows";
import { sheetFromList } from "@/lib/platform/studentData";
import AnswerSheet from "../../a/[id]/AnswerSheet";
import "katex/dist/katex.min.css";
import { studentSolutionsFor } from "@/lib/platform/solutionData";
import { solutionHtml } from "@/lib/platform/solution";
import { mathText } from "@/lib/platform/mathText";
import { typeLabel } from "@/lib/platform/record";
import { myLadders } from "@/lib/platform/rebuildData";
import type { Verdict } from "@/lib/platform/grading";

export const metadata: Metadata = { title: "교재 풀기 · parah maths" };
export const dynamic = "force-dynamic";

type Row = { id: string; seq: string; book_no: string; answer_kind: string; step_points: string | null; part: string; page: number | null; parah_code: string };
type Past = { item_id: string; verdict: Verdict; items: { parah_code: string } | null };

// 해설 글의 lemma 문단에서 제목과 명제 한 줄만(오른쪽 기둥에 싣는 몫). 문단 전체는 아래 해설에서 본다.
function lemmasOf(sol: string): { title: string; claim: string }[] {
  const out: { title: string; claim: string }[] = [];
  for (const block of sol.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const lines = block.trim().split("\n");
    const h = /^\*\*parah lemma\s*·\s*(.+?)\*\*/.exec(lines[0] ?? "");
    if (!h) continue;
    // 명제 줄과, 다음 칸 이름이 나오기 전까지 이어지는 줄(그림 줄은 뺀다)
    const at = lines.findIndex((l) => /^명제\s*·/.test(l.trim()));
    const claimLines: string[] = [];
    if (at >= 0) {
      claimLines.push(lines[at].trim().replace(/^명제\s*·\s*/, ""));
      for (const l of lines.slice(at + 1)) {
        const t = l.trim();
        if (/^(성립 조건|적용|교과 근거|유도|증명|주의|반례|예)\s*·/.test(t)) break;
        if (t && !t.startsWith("![")) claimLines.push(t);
      }
    }
    const claim = claimLines.join("\n");
    out.push({ title: h[1], claim });
  }
  return out;
}
type Block = { key: string; label: string; unit: string; items: Row[] };

// 쪽 정보가 있으면 쪽마다, 없으면 단원 안에서 열 문항씩 한 묶음
function blocksOf(rows: Row[]): Block[] {
  const out: Block[] = [];
  const paged = rows.length > 0 && rows.every((r) => r.page != null);
  for (const r of rows) {
    const unit = r.part || "";
    const last = out[out.length - 1];
    if (paged) {
      const key = `p${r.page}`;
      if (last?.key === key) last.items.push(r);
      else out.push({ key, label: `${r.page}쪽`, unit, items: [r] });
    } else if (last && last.unit === unit && last.items.length < 10) last.items.push(r);
    else out.push({ key: `b${out.length + 1}`, label: "", unit, items: [r] });
  }
  for (const b of out) if (!b.label) b.label = `${b.items[0].book_no || b.items[0].seq}~${b.items[b.items.length - 1].book_no || b.items[b.items.length - 1].seq}`;
  return out;
}

// 학생 › 교재 › 책: 쪽을 골라 그 쪽 번호에 답을 넣으면 바로 채점(매쓰플랫 교재 채점)
export default async function BookSolve({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const { data: issue } = await supabase
    .from("book_issues")
    .select("id, round, textbook:textbooks(id, title, subject)")
    .eq("id", id)
    .eq("student_id", me.id)
    .maybeSingle();
  const book = (issue?.textbook ?? null) as unknown as { id: string; title: string; subject: string } | null;
  if (!issue || !book) notFound();
  const round = (issue.round as number | null) ?? 1;

  const rows = await allRowsOr<Row>(() =>
    supabase.from("items").select("id, seq, book_no, answer_kind, step_points, part, page, parah_code").eq("textbook_id", book.id).is("twin_step", null).order("seq").order("id")
  );
  rows.sort((a, b) => a.seq.localeCompare(b.seq, "ko", { numeric: true }));
  const blocks = blocksOf(rows);

  // 이 회독에 답을 놓은 문항(쪽마다 남은 문항 표시)
  const allTried = new Set(
    (await allRowsOr<{ item_id: string; items: { textbook_id: string } | null }>(() =>
      supabase.from("attempts").select("item_id, items!inner(textbook_id)").eq("student_id", me.id).eq("round", round).eq("items.textbook_id", book.id).order("id")
    )).map((t) => t.item_id)
  );

  const firstOpen = blocks.find((b) => b.items.some((i) => !allTried.has(i.id)));
  const cur = blocks.find((b) => b.key === k) ?? firstOpen ?? blocks[0];
  const idx = cur ? blocks.indexOf(cur) : -1;
  // 한 쪽이 한 묶음(STEP1 등)이면 번호만 보이고 묶음 이름은 제목 옆에
  const heads = cur ? [...new Set(cur.items.map((i) => (i.book_no.match(/^(.*\S)\s+\S+$/)?.[1] ?? "")))] : [];
  const head = heads.length === 1 ? heads[0] : "";
  const shown = cur ? cur.items.map((i) => (head ? { ...i, book_no: i.book_no.slice(head.length).trim() } : i)) : [];
  const items = cur ? await sheetFromList(shown, me.id, round) : [];
  const finished = items.filter((i) => i.state === "correct" || i.state === "wrong");
  const finishedIds = new Set(finished.map((i) => i.id));
  // 해설은 이 쪽 전체를 서버에서 읽되, 화면에는 끝난 문항 것만 싣는다(남은 문항은 lemma 개수만 센다).
  const pageSols = cur ? await studentSolutionsFor(cur.items.map((i) => i.id)) : new Map<string, string>();
  const sols = new Map([...pageSols].filter(([id]) => finishedIds.has(id)));
  const units = [...new Set(blocks.map((b) => b.unit))];
  const unitNow = cur?.unit ?? "";

  // 이 쪽의 유형: 이름, 이 쪽 번호, 이 학생이 그 유형에서 처음 답으로 맞힌 비율(정답률, 처음 놓은 답 기준)
  const codeOf = new Map((cur?.items ?? []).map((i) => [i.id, i.parah_code]));
  const codes = [...new Set((cur?.items ?? []).map((i) => i.parah_code).filter(Boolean))];
  const [typeRows, past] = codes.length
    ? await Promise.all([
        supabase.from("types").select("code, name").in("code", codes).then((r) => (r.data ?? []) as { code: string; name: string }[]),
        allRowsOr<Past>(() =>
          supabase.from("attempts").select("item_id, verdict, items!inner(parah_code)").eq("student_id", me.id).in("items.parah_code", codes).order("created_at").order("id")
        ),
      ])
    : [[], [] as Past[]];
  const typeName = new Map(typeRows.map((t) => [t.code, typeLabel(t.name)]));
  const firstBy = new Map<string, { code: string; v: Verdict }>();
  for (const a of past) if (a.items?.parah_code && !firstBy.has(a.item_id)) firstBy.set(a.item_id, { code: a.items.parah_code, v: a.verdict });
  const stat = new Map<string, { n: number; right: number }>();
  for (const { code, v } of firstBy.values()) {
    const t = stat.get(code) ?? { n: 0, right: 0 };
    t.n++;
    if (v === "correct") t.right++;
    stat.set(code, t);
  }
  // 두 번 놓친 문항이 있으면 그 유형의 쌍둥이 계단으로 바로
  const wrongCodes = new Set(items.filter((i) => i.state === "wrong").map((i) => codeOf.get(i.id) ?? "").filter(Boolean));
  const ladders = wrongCodes.size ? (await myLadders(me.id)).filter((l) => wrongCodes.has(l.ladder.code)) : [];
  const ladderBy = new Map(ladders.map((l) => [l.ladder.code, l.ladder]));
  const meta = Object.fromEntries(
    items.map((i) => {
      const code = codeOf.get(i.id) ?? "";
      const L = ladderBy.get(code);
      return [i.id, { type: typeName.get(code) ?? "", rebuild: L && L.status !== "rebuilt" ? `/s/rebuild/${code}` : "" }];
    })
  );
  const typesHere = codes.map((code) => ({
    code,
    name: typeName.get(code) ?? code,
    nos: shown.filter((i) => i.parah_code === code).map((i) => i.book_no || i.seq),
    stat: stat.get(code) ?? { n: 0, right: 0 },
    ladder: ladderBy.get(code),
  }));

  // lemma: 끝난 문항의 것은 제목·명제를, 남은 문항의 것은 개수만
  const seen = new Set<string>();
  const lemmaOpen: { title: string; claim: string; itemId: string; no: string }[] = [];
  for (const i of finished) {
    for (const l of lemmasOf(sols.get(i.id) ?? "")) {
      if (seen.has(l.title)) continue;
      seen.add(l.title);
      lemmaOpen.push({ ...l, itemId: i.id, no: i.book_no || i.seq });
    }
  }
  const lemmaLocked = new Set(
    [...pageSols].filter(([id]) => !finishedIds.has(id)).flatMap(([, t]) => lemmasOf(t).map((l) => l.title)).filter((t) => !seen.has(t))
  ).size;

  // 진행: 이 책(이 회독)과 이 단원의 쪽
  const unitBlocks = blocks.filter((b) => b.unit === unitNow);
  const unitDone = unitBlocks.filter((b) => b.items.every((i) => allTried.has(i.id))).length;
  const bookDone = rows.filter((r) => allTried.has(r.id)).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  // 쪽 번호·단원·앞뒤 쪽 링크는 미리 받지 않는다. 한 단원이 60쪽이 넘으면 미리 받기가 채점 뒤 새로 고침보다 앞에 줄을 서
  // 화면이 멈춘 듯 보였다(원장 12-12 마플 10쪽). 누를 때 한 쪽만 받는다.
  return (
    <main className="s-book" style={{ paddingBottom: 24 }}>
      <div className="p-backline">
        <Link href="/s/books" className="p-note" style={{ fontSize: 13 }}>← 교재</Link>
      </div>
      <section className="p-stack" style={{ padding: "16px 24px 8px", gap: 2 }}>
        <span className="p-note">{[book.title, book.subject, round > 1 ? `${round}회독` : ""].filter(Boolean).join(" · ")}</span>
        <h1 style={{ fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>{cur ? cur.label : "문항 없음"}</h1>
        {unitNow || head ? <span className="p-note">{[unitNow, head].filter(Boolean).join(" · ")}</span> : null}
      </section>

      {blocks.length > 0 && (
        <nav className="s-pages" aria-label="쪽 고르기">
          <div className="s-pages-units">
            {units.map((u) => {
              const first = blocks.find((b) => b.unit === u)!;
              return (
                <Link key={u} prefetch={false} href={`/s/b/${id}?k=${first.key}`} aria-current={u === unitNow ? "true" : undefined}>
                  {u.replace(/^\d+\s*/, "") || u}
                </Link>
              );
            })}
          </div>
          <div className="s-pages-row">
            {blocks.filter((b) => b.unit === unitNow).map((b) => {
              const left = b.items.filter((i) => !allTried.has(i.id)).length;
              return (
                <Link key={b.key} prefetch={false} href={`/s/b/${id}?k=${b.key}`} aria-current={b.key === cur?.key ? "page" : undefined} data-done={left === 0 ? "" : undefined}>
                  {b.label.replace("쪽", "")}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <div className="s-book-body">
      <div className="s-book-main">
      {cur ? <AnswerSheet key={cur.key} bookIssueId={id} items={items} meta={meta} /> : null}

      <div className="s-pages-step">
        {idx > 0 ? <Link prefetch={false} href={`/s/b/${id}?k=${blocks[idx - 1].key}`}>← {blocks[idx - 1].label}</Link> : <span />}
        {idx >= 0 && idx < blocks.length - 1 ? <Link prefetch={false} href={`/s/b/${id}?k=${blocks[idx + 1].key}`}>{blocks[idx + 1].label} →</Link> : <span />}
      </div>
      {sols.size > 0 ? (
        <section className="p-stack s-sols" style={{ padding: "8px 24px 32px", gap: 0 }}>
          <h2 className="p-kicker">해설 · 끝난 문항</h2>
          {finished.filter((i) => sols.has(i.id)).map((i) => (
            <details key={i.id} id={`sol-${i.id}`} className="s-sol">
              <summary>
                <b>{i.book_no || i.seq}</b>
                <span data-s={i.state}>{i.state === "correct" ? "맞음" : "오답"}</span>
                <em>해설 보기</em>
              </summary>
              <div className="s-sol-body" dangerouslySetInnerHTML={{ __html: solutionHtml(sols.get(i.id)!) }} />
            </details>
          ))}
        </section>
      ) : null}
      </div>

      {cur ? (
        <aside className="s-side" aria-label="이 쪽">
          <section className="s-side-sec">
            <h2 className="s-side-h">진행</h2>
            <div className="s-side-prog">
              <span>{unitNow.replace(/^\d+\s*/, "") || "이 단원"}</span>
              <b>{unitDone} / {unitBlocks.length}쪽</b>
              <i style={{ width: `${pct(unitDone, unitBlocks.length)}%` }} />
            </div>
            <div className="s-side-prog">
              <span>{book.title} 전체</span>
              <b>{bookDone} / {rows.length}문항</b>
              <i style={{ width: `${pct(bookDone, rows.length)}%` }} />
            </div>
          </section>

          {typesHere.length > 0 && (
            <section className="s-side-sec">
              <h2 className="s-side-h">이 쪽의 유형</h2>
              <ul className="s-side-types">
                {typesHere.map((t) => (
                  <li key={t.code}>
                    <span className="s-side-tname">{t.name}</span>
                    <span className="s-side-tmeta">
                      <em>{t.nos.join(" · ")}</em>
                      {t.stat.n ? (
                        <span>
                          정답률 {t.stat.right}/{t.stat.n}
                          <i className="s-side-bar"><i style={{ width: `${pct(t.stat.right, t.stat.n)}%` }} /></i>
                        </span>
                      ) : (
                        <span>처음 만나는 유형</span>
                      )}
                    </span>
                    {t.ladder && t.ladder.status !== "rebuilt" && (
                      <Link className="s-side-go" prefetch={false} href={`/s/rebuild/${t.code}`}>
                        쌍둥이로 다시 풀기 · {Math.min(t.ladder.stage, t.ladder.rungs.length)}/{t.ladder.rungs.length}단 →
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(lemmaOpen.length > 0 || lemmaLocked > 0) && (
            <section className="s-side-sec">
              <h2 className="s-side-h">parah lemma</h2>
              {lemmaOpen.map((l) => (
                <a key={l.title} className="s-side-lemma" href={`#sol-${l.itemId}`}>
                  <b className="s-side-ltitle" dangerouslySetInnerHTML={{ __html: mathText(l.title) }} />
                  {l.claim && <span className="s-side-lclaim" dangerouslySetInnerHTML={{ __html: mathText(l.claim) }} />}
                  <small className="s-side-lgo">{l.no}번 해설에서 →</small>
                </a>
              ))}
              {lemmaLocked > 0 && <p className="s-side-lock">{lemmaOpen.length ? `${lemmaLocked}개 더 · ` : `${lemmaLocked}개 · `}이 쪽 문항을 끝내면 열립니다</p>}
            </section>
          )}
        </aside>
      ) : null}
      </div>

    </main>
  );
}
