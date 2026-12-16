import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/platform/session";
import { ladderCards, myLadders } from "@/lib/platform/rebuildData";
import { STEP_NAME, STEP_NOTE, currentTwin } from "@/lib/platform/rebuild";
import { typeLabel } from "@/lib/platform/record";
import { bodyHtml, mathText, splitChoices } from "@/lib/platform/mathText";
import AnswerSheet from "../../a/[id]/AnswerSheet";
import { studentSolutionsFor } from "@/lib/platform/solutionData";
import { solutionHtml } from "@/lib/platform/solution";

export const metadata: Metadata = { title: "오답 다시 풀기 · parah maths" };
export const dynamic = "force-dynamic";

export default async function RebuildLadder({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw);
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const view = (await myLadders(me.id)).find((v) => v.ladder.code === code);
  if (!view) notFound();
  const l = view.ladder;
  const cards = await ladderCards(me.id, view);
  const now = currentTwin(l);
  // 끝난 단계(맞힘·두 번 놓침)의 쌍둥이 해설 — 학생용만
  const doneIds = l.rungs.filter((r) => r.state === "correct" || r.state === "wrong").map((r) => cards.get(r.step)?.id).filter(Boolean) as string[];
  const sols = await studentSolutionsFor(doneIds);

  return (
    <main>
      <div className="p-backline">
        <Link href="/s/rebuild" className="p-note" style={{ fontSize: 13 }}>← 오답</Link>
        <span className="p-label">{l.code}</span>
      </div>
      <section className="p-stack" style={{ padding: "16px 24px 12px", gap: 2 }}>
        <span className="p-note">{view.unit}</span>
        <h1 style={{ fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>{typeLabel(view.name) || l.code}</h1>
        {l.status === "rebuilt" && <p className="p-note" style={{ color: "var(--moss)" }}>세 단계를 모두 맞혔습니다. 이 유형을 다시 세웠습니다.</p>}
      </section>

      <ol className="p-rb">
        <li className="p-rb-step" data-kind="origin">
          <div className="p-rb-tag"><b className="p-rb-o">ORIGIN</b><span>놓친 문항</span></div>
          <dl className="p-rb-meta">
            <div><dt>어디서</dt><dd>{view.where || "·"}{l.others ? ` · 같은 유형 ${l.others}문항 더` : ""}</dd></div>
            <div><dt>내 답</dt><dd className="p-mono">{view.mine.replace(/-/g, "−") || "·"}</dd></div>
            {view.cause && !view.cause.generic ? (
              // 단정하지 않는다: 같은 값이 나오는 길 하나를 보여 줄 뿐. 이 계단의 쌍둥이에도 그 함정이 들어 있다.
              <div><dt>같은 값이 나오는 길</dt><dd>{view.cause.name}<span className="p-note" style={{ display: "block", marginTop: 2 }}>그럴 수도 있는 한 가지 길. 아래 쌍둥이에 같은 자리가 있습니다.</span></dd></div>
            ) : null}
          </dl>
        </li>

        {l.rungs.map((r) => {
          const c = cards.get(r.step);
          const current = now && c && now.id === c.id;
          let note = "";
          if (!r.twin) note = "이 단계 쌍둥이가 아직 없습니다. 선생님이 만들면 열립니다.";
          else if (r.state === "correct") note = "맞혔습니다";
          else if (r.state === "wrong") note = "두 번 놓쳤습니다. 선생님과 함께 봅니다.";
          else if (r.state === "pending") note = "답의 꼴을 선생님이 보고 판정합니다.";
          else if (!r.open) note = `STEP ${r.step - 1}을 맞히면 열립니다`;
          return (
            <li key={r.step} className="p-rb-step" data-state={current ? "now" : r.state === "correct" ? "done" : r.open ? "open" : "locked"}>
              <div className="p-rb-tag">
                <b className="p-rb-s">STEP {r.step}</b>
                <span>{STEP_NAME[r.step]}</span>
                <i>{STEP_NOTE[r.step]}</i>
              </div>
              {(current || r.state === "correct") && c?.body && (
                <div className="p-rb-body">
                  <div dangerouslySetInnerHTML={{ __html: bodyHtml(c.body) }} />
                  {c.choices && (
                    <ol className="p-rb-choices">
                      {splitChoices(c.choices).map((ch, i) => (
                        <li key={i}><span>{"①②③④⑤"[i]}</span> <span dangerouslySetInnerHTML={{ __html: mathText(ch) }} /></li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
              {current && !c?.body && <p className="p-note">본문이 아직 없습니다. 선생님께 받은 종이로 풀어 주세요.</p>}
              {note && !current && <p className="p-note">{note}</p>}
              {c && sols.has(c.id) && (r.state === "correct" || r.state === "wrong") ? (
                <details className="s-sol">
                  <summary><b>STEP {r.step}</b><span data-s={r.state}>{r.state === "correct" ? "맞음" : "오답"}</span><em>해설 보기</em></summary>
                  <div className="s-sol-body" dangerouslySetInnerHTML={{ __html: solutionHtml(sols.get(c.id)!) }} />
                </details>
              ) : null}
              {current && c && (
                <div style={{ margin: "0 -24px" }}>
                  <AnswerSheet
                    key={c.id}
                    rebuildCode={l.code}
                    items={[{ id: c.id, seq: "", book_no: `S${r.step}`, answer_kind: c.answer_kind, state: c.state, tries: c.tries, last: c.last, essay: false, steps: [], note: "", score: null, photo: false }]}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
