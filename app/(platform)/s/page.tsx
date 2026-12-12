import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/platform/session";
import { assignmentTitle, bookLabel, myAssignments, sheetItems } from "@/lib/platform/studentData";
import { logoutAction } from "../login/actions";
import { CheerOnEnter } from "../components/cheer/CatCheer";
import { enterCheerFor } from "@/lib/platform/cheerServer";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { allRowsOr } from "@/lib/platform/allRows";
import type { Verdict } from "@/lib/platform/grading";
import { myLadders } from "@/lib/platform/rebuildData";
import { InfoTip } from "../components/InfoTip";
import { spineName, spineTone } from "@/lib/platform/bookSpine";

type Try = { item_id: string; verdict: Verdict; round: number | null; items: { textbook_id: string; twin_step: number | null } | null };
type Issue = { id: string; round: number; textbook: { id: string; title: string; subject: string } | null };

// 내 자리(원장 12-12 '2번 안'): 내 반, 출제된 교재, 지난 기록. 기록이 쌓이면 저절로 채워진다.
async function mySeat(meId: string) {
  const supabase = await createSupabaseServer();
  const admin = createSupabaseAdmin();
  const [{ data: det }, { data: issueRows }, tries] = await Promise.all([
    admin.from("student_details").select("class_id").eq("student_id", meId).maybeSingle(),
    supabase.from("book_issues").select("id, round, textbook:textbooks(id, title, subject)").eq("student_id", meId).order("created_at", { ascending: false }),
    allRowsOr<Try>(() => supabase.from("attempts").select("item_id, verdict, round, items(textbook_id, twin_step)").eq("student_id", meId).order("created_at").order("id")),
  ]);
  let klass: { name: string; schedule: string; teacher: string } | null = null;
  if (det?.class_id) {
    const { data: c } = await admin.from("classes").select("name, schedule, teacher_id").eq("id", det.class_id).maybeSingle();
    if (c) {
      const { data: t } = c.teacher_id ? await admin.from("profiles").select("name").eq("id", c.teacher_id).maybeSingle() : { data: null };
      klass = { name: c.name, schedule: c.schedule ?? "", teacher: t?.name ?? "" };
    }
  }
  const issues = ((issueRows ?? []) as unknown as Issue[]).filter((i) => i.textbook);
  const bookIds = [...new Set(issues.map((i) => i.textbook!.id))];
  const totals = new Map(
    await Promise.all(
      bookIds.map(async (b) => {
        const { count } = await supabase.from("items").select("id", { count: "exact", head: true }).eq("textbook_id", b).is("twin_step", null);
        return [b, count ?? 0] as const;
      })
    )
  );
  // 지난 기록: 푼 문항(쌍둥이 빼고), 정답률(문항마다 처음 낸 답), 쌍둥이 맞힘(오답 계단에서 맞힌 문항)
  const first = new Map<string, Verdict>();
  const solvedBy = new Map<string, Set<string>>();
  const twinRight = new Set<string>();
  for (const t of tries) {
    if (t.items?.twin_step != null) {
      if (t.verdict === "correct") twinRight.add(t.item_id);
      continue;
    }
    if (!first.has(t.item_id)) first.set(t.item_id, t.verdict);
    const k = `${t.items?.textbook_id}:${t.round ?? 1}`;
    if (!solvedBy.has(k)) solvedBy.set(k, new Set());
    solvedBy.get(k)!.add(t.item_id);
  }
  const graded = [...first.values()].filter((v) => v !== "pending");
  const books = issues.map((i) => ({
    id: i.id,
    title: i.textbook!.title,
    subject: i.textbook!.subject,
    round: i.round,
    done: solvedBy.get(`${i.textbook!.id}:${i.round}`)?.size ?? 0,
    total: totals.get(i.textbook!.id) ?? 0,
  }));
  books.sort((a, b) => spineTone(a.title) - spineTone(b.title) || a.round - b.round); // 서가: 옅은 책등부터 짙은 책등으로
  return {
    klass,
    books,
    solved: first.size,
    rate: graded.length ? Math.round((graded.filter((v) => v === "correct").length / graded.length) * 100) : null,
    twins: twinRight.size,
  };
}

// 이번 주(원장 12-12, 매쓰플랫 '이번주 학습정보'를 parah 식으로): 월요일 0시(한국 시각)부터.
// 학습 시간은 챌린지가 생기면 넣는다(원장 12-12).
function weekStartKST(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600_000); // 한국 시각을 UTC 칸에 놓고 계산
  const back = (kst.getUTCDay() + 6) % 7; // 월 0 … 일 6
  const mon = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - back);
  return new Date(mon - 9 * 3600_000).toISOString();
}

type WeekType = { code: string; name: string; done: number; total: number; top: boolean };

async function myWeek(meId: string) {
  const supabase = await createSupabaseServer();
  const since = weekStartKST();
  const [rows, ladders] = await Promise.all([
    allRowsOr<{ item_id: string; verdict: Verdict }>(() =>
      supabase.from("attempts").select("item_id, verdict").eq("student_id", meId).gte("created_at", since).order("created_at").order("id")
    ),
    myLadders(meId),
  ]);
  const placed = new Set(rows.map((r) => r.item_id));
  const rightNow = new Set(rows.filter((r) => r.verdict === "correct").map((r) => r.item_id));
  // 계단이 오른 유형: 이번 주에 맞힌 쌍둥이로 한 단 이상 오른 유형. 끝까지: 마지막 단을 이번 주에 맞힌 유형.
  const up: WeekType[] = [];
  for (const v of ladders) {
    const L = v.ladder;
    const cleared = L.rungs.filter((r) => r.state === "correct" && r.twin && rightNow.has(r.twin.id));
    if (cleared.length === 0) continue;
    const lastTwin = L.rungs[L.rungs.length - 1]?.twin;
    const top = L.status === "rebuilt" && !!lastTwin && rightNow.has(lastTwin.id);
    up.push({ code: L.code, name: v.name || L.code, done: Math.min(L.stage, L.rungs.length), total: L.rungs.length, top });
  }
  up.sort((a, b) => a.code.localeCompare(b.code));
  return { placed: placed.size, up, top: up.filter((t) => t.top) };
}

export const metadata: Metadata = { title: "오늘 · parah maths" };
export const dynamic = "force-dynamic";

function weekLabel() {
  const d = new Date(new Date(weekStartKST()).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} 월요일부터`;
}

function due(d: string | null) {
  if (!d) return "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (d === today) return "오늘";
  const [, m, day] = d.split("-");
  return `${Number(m)}.${Number(day)}`;
}


export default async function StudentToday({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const { w } = await searchParams;
  const [list, enter, seat, week] = await Promise.all([myAssignments(), enterCheerFor(me.id), mySeat(me.id), myWeek(me.id)]);
  const shown = w === "up" ? week.up : w === "top" ? week.top : null;
  const rows = await Promise.all(
    list.map(async (a) => {
      const items = await sheetItems(a, me.id);
      const done = items.filter((i) => i.state !== "open" && i.state !== "retry").length;
      return { a, total: items.length, done };
    })
  );
  const open = rows.filter((r) => r.total === 0 || r.done < r.total);
  const finished = rows.filter((r) => r.total > 0 && r.done >= r.total);
  const nowId = open[0]?.a.id;

  return (
    <main>
      {enter && <CheerOnEnter moment={enter.moment} note={enter.note} />}
      {/* 오늘 화면 머리에만 로그인과 같은 숲 사진(원장 선택 12-11). 서재·기록은 종이 그대로 */}
      <section className="p-pad p-stack p-today-head" style={{ gap: 4 }}>
        <h1 className="p-word-m">today<i>.</i></h1>
        <div className="p-mline">{open.length ? `남은 과제 ${open.length}` : finished.length ? "오늘 낼 것은 다 냈습니다" : "받은 과제 0"}</div>
        <span className="p-today-credit" aria-hidden="true">사진 Michael Held, Unsplash</span>
      </section>

      <section className="p-stack" style={{ padding: "0 24px" }}>
        <div className="p-section-head">
          <h2 className="p-h2">오늘의 과제</h2>
          <span className="p-label">마감</span>
        </div>

        {open.length === 0 && (
          <div className="p-empty" style={{ marginTop: 12 }}>
            <span style={{ fontWeight: 500, fontSize: 15 }}>{finished.length ? "받은 과제를 모두 제출했습니다" : "아직 받은 과제가 없습니다"}</span>
            <span className="p-note">선생님이 과제를 내면 이 자리에 순서대로 놓입니다.</span>
          </div>
        )}

        {open.map(({ a, total, done }) => {
          const now = a.id === nowId;
          return (
            <Link key={a.id} href={`/s/a/${a.id}`} className={now ? "p-task p-task-now" : "p-task"}>
              <span className="p-stack" style={{ gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{bookLabel(a)}</span>
                <span style={{ fontWeight: 500, fontSize: 15 }}>{assignmentTitle(a)}</span>
              </span>
              <span className="p-stack" style={{ alignItems: "flex-end", gap: 2 }}>
                <span style={{ fontWeight: 700, fontSize: 12 }}>{now ? "지금" : due(a.due_on)}</span>
                <span style={{ fontSize: 12, color: now ? undefined : "var(--steel)" }}>{done} / {total}</span>
              </span>
            </Link>
          );
        })}

        {finished.length > 0 && (
          <details style={{ marginTop: 16 }}>
            <summary className="p-note" style={{ cursor: "pointer" }}>제출한 과제 {finished.length}</summary>
            {finished.map(({ a, total }) => (
              <Link key={a.id} href={`/s/a/${a.id}`} className="p-task">
                <span style={{ fontWeight: 500, fontSize: 14 }}>{bookLabel(a)} · {assignmentTitle(a)}</span>
                <span className="p-note">{total} / {total}</span>
              </Link>
            ))}
          </details>
        )}
      </section>

      <section className="p-stack s-seat s-arch" aria-label="이번 주">
        <div className="p-section-head">
          <h2 className="p-h2 s-week-h">
            이번 주
            <InfoTip
              label="이번 주"
              title="이번 주에 한 공부를 모아 봅니다"
              lines={[
                "월요일 0시부터 셉니다.",
                "푼 문항은 이번 주에 제출한 문항 수입니다. 같은 문항을 다시 내도 하나로 셉니다.",
                "계단이 오른 유형은 오답 계단에서 이번 주에 한 단 이상 오른 유형입니다. 숫자를 누르면 목록이 나옵니다.",
                "끝까지 오른 유형은 계단의 마지막 단까지 이번 주에 맞힌 유형입니다.",
              ]}
            />
          </h2>
          <span className="p-label">{weekLabel()}</span>
        </div>
        <dl className="s-seat-nums s-week">
          <div>
            <dt>푼 문항</dt>
            <dd>{week.placed}</dd>
          </div>
          <div>
            <dt>계단이 오른 유형</dt>
            <dd>
              {week.up.length ? (
                <Link href={w === "up" ? "/s" : "/s?w=up"} scroll={false} data-on={w === "up" ? "" : undefined}>{week.up.length}</Link>
              ) : (
                0
              )}
            </dd>
          </div>
          <div>
            <dt>끝까지 오른 유형</dt>
            <dd>
              {week.top.length ? (
                <Link href={w === "top" ? "/s" : "/s?w=top"} scroll={false} data-on={w === "top" ? "" : undefined}>{week.top.length}</Link>
              ) : (
                0
              )}
            </dd>
          </div>
        </dl>
        {shown && shown.length > 0 && (
          <ul className="s-week-list" aria-label={w === "top" ? "끝까지 오른 유형" : "계단이 오른 유형"}>
            {shown.map((t) => (
              <li key={t.code}>
                <span className="s-week-code">{t.code}</span>
                <span className="s-week-name">{t.name}</span>
                {t.done >= t.total ? (
                  <span className="s-week-step" data-top="">{t.total}/{t.total}단</span>
                ) : (
                  <Link href={`/s/rebuild/${t.code}`} className="s-week-step">{t.done}/{t.total}단 →</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="p-stack s-seat" aria-label="내 자리">
        <div className="p-section-head">
          <h2 className="p-h2 s-week-h">
            내 자리
            <InfoTip
              label="내 자리"
              title="처음부터 지금까지 쌓인 기록입니다"
              lines={[
                "푼 문항은 교재와 학습지에서 답을 낸 문항 수입니다. 쌍둥이는 따로 셉니다.",
                "정답률은 문항마다 처음 낸 답으로 셉니다. 고쳐서 맞힌 답은 넣지 않습니다.",
                "채점 대기 문항은 정답률에 넣지 않습니다.",
                "쌍둥이 맞힘은 오답 계단에서 맞힌 쌍둥이 문항 수입니다.",
                "교재 칸의 막대는 그 책에서 답을 낸 문항의 몫입니다.",
              ]}
            />
          </h2>
          <Link href="/s/record" className="p-label">기록 →</Link>
        </div>
        <dl className="s-seat-class">
          <div>
            <dt>반</dt>
            <dd>{seat.klass?.name ?? "아직 반 없음"}</dd>
          </div>
          <div>
            <dt>수업</dt>
            <dd>{seat.klass?.schedule || "·"}</dd>
          </div>
          <div>
            <dt>담당</dt>
            <dd>{seat.klass?.teacher ? `${seat.klass.teacher} 선생님` : "·"}</dd>
          </div>
        </dl>
        <dl className="s-seat-nums">
          <div>
            <dt>푼 문항</dt>
            <dd>{seat.solved}</dd>
          </div>
          <div>
            <dt>정답률</dt>
            <dd data-none={seat.rate === null ? "" : undefined}>{seat.rate === null ? "아직" : `${seat.rate}%`}</dd>
          </div>
          <div>
            <dt>쌍둥이 맞힘</dt>
            <dd>{seat.twins}</dd>
          </div>
        </dl>
        {seat.solved === 0 && <p className="p-note" style={{ margin: 0 }}>첫 답을 제출하면 숫자가 채워집니다.</p>}
        <div className="s-seat-books">
          {seat.books.length === 0 ? (
            <div className="s-seat-book s-seat-book-empty">
              <b>출제된 교재 없음</b>
              <span>선생님이 교재를 내면 이 자리에 놓입니다.</span>
            </div>
          ) : (
            seat.books.map((b) => (
              <Link key={b.id} href={`/s/b/${b.id}`} className="s-seat-book">
                <span className="s-spine" aria-hidden="true" data-tone={spineTone(b.title)} data-ko={/[가-힣]/.test(spineName(b.title)) ? "" : undefined}>{spineName(b.title)}</span>
                <span className="s-seat-sub">
                  {b.subject}
                  {b.round > 1 ? ` · ${b.round}회독` : ""}
                </span>
                <b>{b.title}</b>
                <span className="s-seat-prog">
                  <i>
                    <i style={{ width: `${b.total ? Math.min(100, (b.done / b.total) * 100) : 0}%` }} />
                  </i>
                  {b.done} / {b.total}문항
                </span>
              </Link>
            ))
          )}
        </div>
      </section>

      <section style={{ padding: "40px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="p-label">{me.name} · {me.loginId}</span>
        <form action={logoutAction}>
          <button className="p-link-btn">나가기</button>
        </form>
      </section>
    </main>
  );
}
