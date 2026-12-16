import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import Link from "next/link";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import ImportForm from "./ImportForm";
import CheckForm from "./CheckForm";
import IssueForm from "./IssueForm";
import { hubTree } from "@/lib/platform/studentHub";
import { SCHOOL_LABEL, courseOrder, schoolOf } from "@/lib/platform/courses";
import { allRowsOr } from "@/lib/platform/allRows";
import { SpineChip } from "../../components/SpineChip";

export const metadata: Metadata = { title: "교재와 정답 · parah maths" };
export const dynamic = "force-dynamic";

type Book = { id: string; title: string; subject: string; part: string; kind: "market" | "own"; layer: string | null };
type Item = {
  id: string; seq: string; book_no: string; source_type: string; parah_code: string; part: string;
  answer_kind: string; director_check: string; memo: string; step_points: string;
};

const LAYERS = [
  { key: "OPUS", note: "심화" },
  { key: "ELICIT", note: "엑기스" },
  { key: "RADIX", note: "기초·표준" },
] as const;

// 답 종류 막대의 색 — 구조(pine) · 두 번째 목소리(moss) · 손이 닿는 것(wood) · 나머지(smoke)
const KIND_TONE: Record<string, string> = { 객관식: "var(--pine)", 수: "var(--moss)", "여러 답": "var(--wood)" };
const KIND_INPUT: Record<string, string> = {
  객관식: "번호 버튼 1~5", 수: "칸 하나 + 키패드", 소수: "칸 하나 + 키패드", 분수: "분수 칸",
  근호: "근호 키패드", 범위: "범위 키패드", 식: "식 키패드 · 꼴이 다르면 확인", "여러 답": "답의 수만큼 칸", 문장: "고르기로 바꿀 것",
};

const NOTE: Record<string, string> = {
  none: "출제할 학생을 한 명 이상 고릅니다.",
  had: "고른 학생은 모두 이미 이 책을 가지고 있습니다. 한 번 더 돌리려면 그 학생의 교재 탭에서 재출제합니다.",
  fail: "출제하지 못했습니다. 합본 SQL을 실행했는지 확인합니다.",
};

export default async function TextbooksPage({ searchParams }: { searchParams: Promise<{ book?: string; ok?: string; err?: string; n?: string }> }) {
  const me = await requireRole("director", "vice");
  const { book: bookParam, ok, err, n } = await searchParams;
  const admin = createSupabaseAdmin();

  const [{ data: booksRaw }, { count: typeCount }, tree] = await Promise.all([
    admin.from("textbooks").select("id, title, subject, part, kind, layer").order("created_at"),
    admin.from("types").select("code", { count: "exact", head: true }),
    hubTree(me),
  ]);
  const books = ((booksRaw ?? []) as Book[]).sort((a, b) => courseOrder(a.subject, b.subject));
  // 과정마다 묶어 보인다 — 학교급 → 과정 → 출처 (12-11)
  const courseList = [...new Set(books.map((b) => b.subject))];
  const market = books.filter((b) => b.kind === "market");
  const book = books.find((b) => b.id === bookParam) ?? market[0] ?? books[0];

  // 교재마다 문항 수
  const counts = new Map<string, number>();
  await Promise.all(
    books.map(async (b) => {
      const { count } = await admin.from("items").select("id", { count: "exact", head: true }).eq("textbook_id", b.id);
      counts.set(b.id, count ?? 0);
    })
  );

  let items: Item[] = [];
  let answers = new Map<string, string>();
  if (book) {
    items = await allRowsOr<Item>(() =>
      admin
        .from("items")
        .select("id, seq, book_no, source_type, parah_code, part, answer_kind, director_check, memo, step_points")
        .eq("textbook_id", book.id)
        .order("seq")
        .order("id")
    );
    // 원장 화면에서만 정답을 보인다(서버에서 그려 보냄).
    const ans = await allRowsOr<{ item_id: string; answer: string }>(() =>
      admin.from("item_answers").select("item_id, answer, items!inner(textbook_id)").eq("items.textbook_id", book.id).order("item_id")
    );
    answers = new Map(ans.map((a) => [a.item_id, a.answer]));
  }

  // 이 책을 가진 학생 — 학생마다 가장 뒤 회차 하나. 누르면 그 학생의 교재 탭(그 출제가 펼쳐진 채로).
  const holders = new Map<string, { issue: string; round: number }>();
  if (book) {
    const { data: iss } = await admin.from("book_issues").select("id, student_id, round").eq("textbook_id", book.id).order("round");
    for (const r of (iss ?? []) as { id: string; student_id: string; round: number }[]) holders.set(r.student_id, { issue: r.id, round: r.round });
  }
  const people = tree.flatMap((k) => k.students.map((x) => ({ ...x, klass: k.name })));
  const holding = people.filter((x) => holders.has(x.id));
  // 쌍둥이 문항 묶음(층 없는 자체 교재)은 학생에게 쥐여 주는 책이 아니다.
  const issuable = !!book && (book.kind !== "own" || !!book.layer);

  const kinds = new Map<string, number>();
  for (const it of items) kinds.set(it.answer_kind, (kinds.get(it.answer_kind) ?? 0) + 1);
  const kindList = [...kinds.entries()].sort((a, b) => b[1] - a[1]);
  const withCode = items.filter((i) => i.parah_code).length;
  const checked = items.filter((i) => i.director_check === "확인").length;

  // 묶음: 대단원(part) 안에서 책의 유형 번호(source_type)가 바뀔 때마다. 화면에는 내부 코드 대신 단원·유형 이름을 쓴다(원장 12-13).
  const groups: { key: string; part: string; src: string; rows: Item[] }[] = [];
  for (const it of items) {
    const key = `${it.part}|${it.source_type || "·"}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(it);
    else groups.push({ key, part: it.part, src: it.source_type, rows: [it] });
  }
  const codeList = [...new Set(items.map((i) => i.parah_code).filter(Boolean))];
  const typeRows = codeList.length
    ? await allRowsOr<{ code: string; unit: string; name: string }>(() => admin.from("types").select("code, unit, name").in("code", codeList).order("code"))
    : [];
  const typeOf = new Map(typeRows.map((t) => [t.code, t]));
  // 시중교재 유형 번호(M1-01-17 = 대단원 1 · 책 단원 01 · 유형 17)는 '책 단원 1 · 유형 17'로 읽어 준다
  const bookStep = (src: string) => {
    const m = /^[A-Z]\d+-(\d+)-(\d+)$/.exec(src);
    return m ? `책 ${Number(m[1])}단원 · 유형 ${Number(m[2])}` : src;
  };
  // 메모가 대단원 이름과 같으면 빈 칸으로 본다(ELICIT 등은 메모에 단원을 적어 둠)
  const memoOf = (r: Item) => [r.step_points && `배점 ${r.step_points}`, r.memo && r.memo !== r.part ? r.memo : ""].filter(Boolean).join(" · ");

  const label = (b: Book) => [b.title, b.subject, b.part === "전권" ? "" : b.part].filter(Boolean).join(" · ");

  return (
    <div className="p-desk">
      <Mast word="books" title="교재와 정답" note="자체교재 세 층과 시중교재. 시중교재는 번호·정답·유형만 둡니다" aside={<><Num n={books.filter((b) => b.kind === "own").length} label="자체교재" /><Num n={market.length} label="시중교재" /><Num n={typeCount ?? 0} label="유형" /></>} />
      <nav aria-label="서가" className="p-side" style={{ gap: 28, maxWidth: 250, flexBasis: 200 }}>
        <div className="p-stack" style={{ gap: 6 }}>
          <div className="p-kicker" style={{ borderBottom: 0, color: "var(--steel)" }}>자체교재</div>
          {LAYERS.map((l) => {
            const own = books.filter((b) => b.layer === l.key);
            return (
              <div key={l.key} className="p-stack" style={{ minHeight: 44, justifyContent: "center", borderBottom: "var(--hair) solid var(--smoke)", paddingBottom: 6 }}>
                <span style={{ fontFamily: "var(--display)", fontSize: 15, letterSpacing: "0.02em", display: "flex", alignItems: "center" }}><SpineChip title={l.key} />{l.key}</span>
                {own.length === 0 ? (
                  <span className="p-note" style={{ fontSize: 11 }}>{l.note} · {l.key === "ELICIT" ? `기준 유형 ${typeCount ?? 0}` : "대조 전"}</span>
                ) : (
                  own.map((b) => (
                    <Link key={b.id} href={`/d/textbooks?book=${b.id}`} className="p-note" style={{ fontSize: 11 }}>
                      {b.title} · {b.subject} · {counts.get(b.id)}문항
                    </Link>
                  ))
                )}
              </div>
            );
          })}
        </div>

        <div className="p-stack">
          <div className="p-kicker" style={{ color: "var(--steel)", borderBottom: 0 }}>시중교재</div>
          {market.length === 0 && <p className="p-note" style={{ padding: "12px 0" }}>아직 들여온 교재가 없습니다.</p>}
          {courseList.map((c) => market.some((b) => b.subject === c) ? (
            <div key={c} className="p-stack" style={{ gap: 0 }}>
              <div className="p-course-h"><span>{c}</span><small>{schoolOf(c) ? SCHOOL_LABEL[schoolOf(c)!] : ""}</small></div>
          {market.filter((b) => b.subject === c).map((b) => (
            <Link
              key={b.id}
              href={`/d/textbooks?book=${b.id}`}
              aria-current={b.id === book?.id ? "true" : undefined}
              style={{ height: "auto", minHeight: 56, flexDirection: "column", alignItems: "flex-start", justifyContent: "center" }}
            >
              <span style={{ display: "flex", alignItems: "center" }}><SpineChip title={b.title} />{b.title}</span>
              <span style={{ fontSize: 11, fontWeight: 400, paddingLeft: 19 }} className={b.id === book?.id ? undefined : "p-muted"}>
                {[b.part === "전권" ? "" : b.part, `${counts.get(b.id) ?? 0}문항`].filter(Boolean).join(" · ")}
              </span>
            </Link>
          ))}
            </div>
          ) : null)}
        </div>
        <p className="p-note">시중교재는 번호, 정답, 유형만 저장합니다. 문제 원문은 저장하지 않습니다.</p>
      </nav>

      <main className="p-main" style={{ gap: 32 }}>
        {!book ? (
          <section className="p-stack" style={{ gap: 12 }}>
            <div className="p-empty">
              <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>서가가 비어 있습니다</span>
              <span className="p-note">오른쪽에서 유형 체계 시트의 CSV를 한 장씩 들여오면 이 자리에 교재가 꽂힙니다.</span>
            </div>
          </section>
        ) : (
          <>
            <section className="p-stack" style={{ gap: 18 }}>
              <div className="p-stack" style={{ gap: 4 }}>
                <span className="p-note">{book.kind === "own" ? `자체교재 · ${book.layer}` : "시중교재"} · {book.subject}</span>
                <h2 className="p-title" style={{ fontSize: 26, display: "flex", alignItems: "center" }}><SpineChip title={book.title} size="m" />{book.title}{book.part && book.part !== "전권" ? ` · ${book.part}` : ` · ${book.subject}`}</h2>
              </div>

              {issuable && (
                <div className="p-stack p-holders" style={{ gap: 8 }}>
                  <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
                    <h2 style={{ fontSize: 14, fontWeight: 700 }}>이 책을 가진 학생 {holding.length}</h2>
                    <IssueForm
                      bookId={book.id}
                      title={book.title}
                      holding={holding.length}
                      classes={tree.map((k) => ({
                        id: k.id,
                        name: k.name,
                        kids: k.students.map((x) => ({ id: x.id, name: x.name, grade: x.grade ?? "", klass: k.id === "none" ? "" : k.name, had: holders.get(x.id)?.round ?? 0 })),
                      }))}
                    />
                  </div>
                  {ok === "issued" && <p role="status" className="p-note" style={{ color: "var(--moss)" }}>{n}명에게 출제했습니다.</p>}
                  {err && NOTE[err] && <p role="alert" className="p-note" style={{ color: "var(--ember)" }}>{NOTE[err]}</p>}
                  {holding.length === 0 ? (
                    <p className="p-note">아직 아무에게도 출제하지 않았습니다.</p>
                  ) : (
                    <div className="p-holders-list" title="이름을 누르면 그 학생의 교재 탭으로 갑니다">
                      {holding.map((x) => {
                        const h = holders.get(x.id)!;
                        return (
                          <Link key={x.id} href={`/d/students?s=${x.id}&tab=books&book=${h.issue}`}>
                            <b>{x.name}</b>
                            <span>{x.klass}{h.round > 1 ? ` · ${h.round}회독` : ""}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <dl className="p-stats">
                <div><dt>문항</dt><dd>{items.length}</dd></div>
                <div><dt>정답</dt><dd>{answers.size}</dd></div>
                <div><dt>유형 연결</dt><dd>{withCode}</dd></div>
                <div><dt>원장 확인</dt><dd>{checked} <span>/ {items.length}</span></dd></div>
              </dl>

              {kindList.length > 0 && (
                <div className="p-stack" style={{ gap: 10 }}>
                  <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
                    <h2 style={{ fontSize: 14, fontWeight: 700 }}>답 종류 · 학생 화면에 뜰 칸이 여기서 정해집니다</h2>
                    <span className="p-note" style={{ fontSize: 11 }}>정답은 학생 앱으로 내려가지 않습니다</span>
                  </div>
                  <div role="img" aria-label={kindList.map(([k, n]) => `${k} ${n}`).join(", ")} style={{ display: "flex", height: 10, gap: 2 }}>
                    {kindList.map(([k, n]) => (
                      <div key={k} style={{ flex: `${n} 1 0`, minWidth: 6, background: KIND_TONE[k] ?? "var(--smoke)" }} />
                    ))}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12, fontSize: 12, lineHeight: 1.55 }}>
                    {kindList.map(([k, n]) => (
                      <div key={k} className="p-stack">
                        <span style={{ fontWeight: 700, color: k === "객관식" ? undefined : KIND_TONE[k] }}>{k} {n}</span>
                        <span className="p-muted">{KIND_INPUT[k] ?? "선생님 확인"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {groups.length > 0 && (
            <div className="p-tb-folds">
              <div className="p-section-head" style={{ paddingBottom: 8 }}>
                <h2 style={{ fontSize: 14, fontWeight: 700 }}>문항과 정답</h2>
                <span className="p-note" style={{ fontSize: 11 }}>묶음을 누르면 펼쳐집니다</span>
              </div>
            {groups.map((g) => {
              const codes = [...new Set(g.rows.map((r) => r.parah_code).filter(Boolean))];
              const one = codes.length === 1 ? typeOf.get(codes[0]) : undefined;
              // 줄마다 비어 있는 칸은 숨긴다(원장 12-13). 묶음은 접어 두고 한 줄만, 누르면 표가 펼쳐진다(원장 12-16). 한 유형뿐인 묶음은 유형 이름이 제목에 있으니 칸을 뺀다.
              const showNo = g.rows.some((r) => r.book_no && r.book_no !== r.seq);
              const showMemo = g.rows.some((r) => memoOf(r));
              const showType = codes.length !== 1;
              return (
                <details key={g.key + g.rows[0].seq} className="p-tb-fold">
                  <summary className="p-tb-line">
                    <span className="p-tb-name">
                      <small>{[g.part, one?.unit, one ? bookStep(g.src) : ""].filter(Boolean).join(" › ")}</small>
                      <b title={one ? one.code : codes.join(", ")}>
                        {one ? one.name : `${bookStep(g.src)}${codes.length ? ` · 유형 ${codes.length}개` : " · 유형 연결 전"}`}
                      </b>
                    </span>
                    <span className="p-note">{g.rows[0].seq}~{g.rows[g.rows.length - 1].seq} · {g.rows.length}문항</span>
                  </summary>
                  <div className="p-scroll">
                    <table className="p-table p-table-tight" style={{ minWidth: 560, fontSize: 13 }}>
                      <thead>
                        <tr>
                          <th scope="col" style={{ width: "11%" }}>번호</th>
                          {showNo && <th scope="col" style={{ width: "13%", whiteSpace: "nowrap" }}>교재 번호</th>}
                          {showType && <th scope="col">parah 유형</th>}
                          <th scope="col" style={{ width: showType ? "20%" : "34%" }}>정답</th>
                          <th scope="col" style={{ width: "12%" }}>답 종류</th>
                          {showMemo && <th scope="col" style={{ width: "18%" }}>메모</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {g.rows.map((r) => {
                          const t = typeOf.get(r.parah_code);
                          return (
                            <tr key={r.id}>
                              <th scope="row" className="p-mono">{r.seq}</th>
                              {showNo && <td className="p-muted" style={{ whiteSpace: "nowrap" }}>{r.book_no !== r.seq ? r.book_no : ""}</td>}
                              {showType && (
                                <td title={r.parah_code || undefined} style={{ color: "var(--moss)" }}>
                                  {t ? t.name : r.parah_code ? r.parah_code : <span className="p-muted">연결 전</span>}
                                </td>
                              )}
                              <td className="p-mono">{answers.get(r.id)}</td>
                              <td>{r.answer_kind}</td>
                              {showMemo && <td className="p-muted" style={{ fontSize: 12 }}>{memoOf(r)}</td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              );
            })}
            </div>
            )}
          </>
        )}
      </main>

      <aside className="p-aside p-stack" style={{ gap: 24, maxWidth: 380 }}>
        {me.role === "director" && <ImportForm books={books.map((b) => ({ id: b.id, label: label(b) }))} current={book?.id} />}
        {book && <CheckForm bookId={book.id} />}
      </aside>
    </div>
  );
}
