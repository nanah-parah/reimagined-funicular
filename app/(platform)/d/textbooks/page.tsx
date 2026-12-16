import type { Metadata } from "next";
import Mast, { Num } from "../../components/Mast";
import Link from "next/link";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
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

  // 이 책을 가진 학생 — 학생마다 가장 뒤 회차 하나. 출제 창에서 '출제됨·n회독'으로만 쓴다.
  const holders = new Map<string, { issue: string; round: number }>();
  if (book) {
    const { data: iss } = await admin.from("book_issues").select("id, student_id, round").eq("textbook_id", book.id).order("round");
    for (const r of (iss ?? []) as { id: string; student_id: string; round: number }[]) holders.set(r.student_id, { issue: r.id, round: r.round });
  }
  // 쌍둥이 문항 묶음(층 없는 자체 교재)은 학생에게 쥐여 주는 책이 아니다.
  const issuable = !!book && (book.kind !== "own" || !!book.layer);

  const withCode = items.filter((i) => i.parah_code).length;
  const checked = items.filter((i) => i.director_check === "확인").length;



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
              {/* 책 머리 오른쪽에 출제하기만(원장 12-16: 「이 책을 가진 학생」 목록은 빼고, 누가 가졌는지는 학생 › 교재 탭에서) */}
              <div className="p-tb-head">
                <div className="p-stack" style={{ gap: 4, minWidth: 0 }}>
                  <span className="p-note">{book.kind === "own" ? `자체교재 · ${book.layer}` : "시중교재"} · {book.subject}</span>
                  <h2 className="p-title" style={{ fontSize: 26, display: "flex", alignItems: "center" }}><SpineChip title={book.title} size="m" />{book.title}{book.part && book.part !== "전권" ? ` · ${book.part}` : ` · ${book.subject}`}</h2>
                </div>
                {issuable && (
                  <IssueForm
                    bookId={book.id}
                    title={book.title}
                    holding={holders.size}
                    classes={tree.map((k) => ({
                      id: k.id,
                      name: k.name,
                      kids: k.students.map((x) => ({ id: x.id, name: x.name, grade: x.grade ?? "", klass: k.id === "none" ? "" : k.name, had: holders.get(x.id)?.round ?? 0 })),
                    }))}
                  />
                )}
              </div>
              {issuable && ok === "issued" && <p role="status" className="p-flash">{n}명에게 출제했습니다. 숙제는 학생 › 교재 탭에서 냅니다.</p>}
              {issuable && err && NOTE[err] && <p role="alert" className="p-flash" data-k="err">{NOTE[err]}</p>}

              <dl className="p-stats">
                <div><dt>문항</dt><dd>{items.length}</dd></div>
                <div><dt>정답</dt><dd>{answers.size}</dd></div>
                <div><dt>유형 연결</dt><dd>{withCode}</dd></div>
                <div><dt>원장 확인</dt><dd>{checked} <span>/ {items.length}</span></dd></div>
              </dl>

            </section>

          </>
        )}
      </main>

      {/* 정답 들여오기·채점 시험해 보기는 원장이 화면에서 뺌(12-16). 교재는 검산한 SQL로 들어간다. ImportForm·CheckForm 코드는 남겨 둠 */}
    </div>
  );
}
