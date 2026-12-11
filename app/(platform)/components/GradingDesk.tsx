import Link from "next/link";
import Mast, { Num } from "./Mast";
import type { Me } from "@/lib/platform/session";
import { detail, gradableStudents, queue } from "@/lib/platform/gradingDesk";
import { mathText } from "@/lib/platform/mathText";
import { gradeAttemptAction, rerunAiAction } from "../d/grading/actions";
import { solutionHtml } from "@/lib/platform/solution";

const VERDICT: Record<string, string> = { correct: "맞음", wrong: "틀림", pending: "채점 전" };
const AI_VERDICT: Record<string, string> = { correct: "맞음으로 봄", wrong: "틀림으로 봄", unsure: "판단 보류" };
const AI_STATUS: Record<string, string> = {
  off: "Claude 1차 채점이 꺼져 있습니다(API 키를 넣기 전에 올라온 사진).",
  failed: "Claude가 이 사진을 읽지 못했습니다.",
  refused: "Claude가 이 사진의 채점을 사양했습니다.",
};
const when = (t: string) => t.slice(5, 16).replace("-", ".").replace("T", " ");

// 채점함 — 왼쪽 목록, 가운데 풀이, 오른쪽 채점. 캔버스 「서술형 채점함」.
export default async function GradingDesk({ me, base, sp }: { me: Me; base: string; sp: { a?: string; tab?: string; error?: string; done?: string } }) {
  const students = await gradableStudents(me);
  const doneTab = sp.tab === "done";
  const list = await queue(students, doneTab);
  const pendingCount = doneTab ? (await queue(students, false)).length : list.length;
  const pick = sp.a ? Number(sp.a) : doneTab ? null : list[0]?.id ?? null;
  const d = pick ? await detail(pick, students) : null;
  const next = d && !doneTab ? list.find((q) => q.id !== d.id && q.created_at >= d.created_at)?.id ?? list.find((q) => q.id !== d.id)?.id : undefined;
  // 채점 전이면 Claude 제안을 미리 채워 둔다. 확정은 선생님이 누를 때.
  const ai = d?.ai?.status === "done" ? d.ai : null;
  const scores = d?.stepScores ? d.stepScores.split("·").map(Number) : d?.verdict === "pending" && ai?.stepScores.length ? ai.stepScores : [];
  const preVerdict = d?.verdict !== "pending" ? d?.verdict : ai?.verdict;

  return (
    <div className="p-desk">
      <Mast word="grading" title="서술형 채점함" note="풀이 사진과, 키패드로 읽히지 않는 꼴의 답이 모입니다" aside={<Num n={pendingCount} label="채점 전" />} />
      <nav className="p-side" aria-label="채점함">
        <Link href={base} aria-current={!doneTab ? "true" : undefined}>
          채점 전 <span className="p-mono">{pendingCount}</span>
        </Link>
        <Link href={`${base}?tab=done`} aria-current={doneTab ? "true" : undefined}>
          채점 완료
        </Link>
        <div className="p-stack" style={{ marginTop: 16 }}>
          {list.map((q) => (
            <Link key={q.id} href={`${base}?a=${q.id}${doneTab ? "&tab=done" : ""}`} className="p-gr-item" aria-current={q.id === d?.id ? "true" : undefined}>
              <span>
                <b>{q.student.name}</b> <span className="p-muted">{q.item.label}</span>
              </span>
              <span className="p-label">{q.photo ? "사진" : q.item.essay ? "서술" : q.item.kind} · {when(q.created_at)}</span>
            </Link>
          ))}
          {list.length === 0 && <p className="p-note" style={{ paddingTop: 12 }}>{doneTab ? "아직 채점을 마친 답이 없습니다." : "채점할 답이 없습니다."}</p>}
        </div>
      </nav>

      <main className="p-main" style={{ gap: 20 }}>
        {sp.error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{sp.error}</p>}
        {sp.done && !d && <p className="p-alert" role="status" style={{ color: "var(--moss)" }}>모두 채점했습니다.</p>}
        {!d ? (
          <div className="p-empty">
            <span style={{ fontWeight: 500, fontSize: 15 }}>{doneTab ? "왼쪽에서 다시 볼 답을 고르세요" : "채점할 답이 없습니다"}</span>
            <span className="p-note">서술형 풀이 사진과, 키패드로 읽히지 않는 꼴의 답이 이 자리에 모입니다.</span>
          </div>
        ) : (
          <>
            <div className="p-section-head" style={{ borderBottom: 0 }}>
              <h2 className="p-title">
                {d.student.name} · {d.item.label}
              </h2>
              <span className="p-note">{d.item.code} {d.typeName} · {VERDICT[d.verdict]}</span>
            </div>
            {d.body && <div className="p-gr-body" dangerouslySetInnerHTML={{ __html: mathText(d.body) }} />}
            {d.teacherSol ? (
              <details className="p-gr-sol">
                <summary>선생님용 해설</summary>
                <div className="s-sol-body" dangerouslySetInnerHTML={{ __html: solutionHtml(d.teacherSol) }} />
              </details>
            ) : null}
            {d.photoUrl ? (
              <a href={d.photoUrl} target="_blank" rel="noreferrer" className="p-gr-photo">
                {/* eslint-disable-next-line @next/next/no-img-element -- 잠깐 열리는 서명 주소라 이미지 최적화를 거치지 않는다 */}
                <img src={d.photoUrl} alt={`${d.student.name}의 풀이 사진`} />
              </a>
            ) : d.item.essay ? (
              <p className="p-note">풀이 사진 없이 답만 놓았습니다.</p>
            ) : null}
            {d.photoUrl && (
              <section className="p-gr-ai" aria-label="Claude 1차 채점">
                <div className="p-gr-ai-head">
                  <span className="p-kicker">Claude 1차 채점 · 학생에게는 보이지 않습니다</span>
                  {ai && (
                    <span className="p-gr-ai-verdict" data-v={ai.verdict ?? ""}>
                      {AI_VERDICT[ai.verdict ?? "unsure"]}
                      {ai.score !== null && d.steps.length ? ` · ${ai.stepScores.join("·")} = ${ai.score}/${d.steps.reduce((a, b) => a + b, 0)}점` : ""}
                    </span>
                  )}
                </div>
                {ai ? (
                  <>
                    {ai.readAnswer && <p className="p-note">사진에서 읽은 최종 답 · <b>{ai.readAnswer}</b></p>}
                    {ai.note && <div className="p-gr-ai-note" dangerouslySetInnerHTML={{ __html: mathText(ai.note) }} />}
                  </>
                ) : (
                  <p className="p-note">{d.ai ? AI_STATUS[d.ai.status] ?? "" : "아직 읽는 중이거나, 1차 채점 기록이 없습니다."}{d.ai?.note && d.ai.status !== "off" ? ` ${d.ai.note}` : ""}</p>
                )}
                {(!ai || d.ai?.status !== "done") && (
                  <form action={rerunAiAction}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="p-btn p-btn-wood" style={{ height: 34, fontSize: 13 }}>Claude에게 다시 읽히기</button>
                  </form>
                )}
              </section>
            )}
            <dl className="p-stats" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <div><dt>학생 답</dt><dd style={{ fontSize: 18, fontWeight: 500 }}>{d.submitted}</dd></div>
              <div><dt>정답</dt><dd style={{ fontSize: 18, fontWeight: 500 }}>{d.answer || "—"}</dd></div>
              <div><dt>앞선 시도</dt><dd style={{ fontSize: 13, fontWeight: 400 }}>{d.earlier.length ? d.earlier.map((e) => `${e.submitted} (${VERDICT[e.verdict]})`).join(", ") : "없음"}</dd></div>
            </dl>
          </>
        )}
      </main>

      {d && (
        <aside className="p-aside">
          <form action={gradeAttemptAction} className="p-form">
            <input type="hidden" name="id" value={d.id} />
            {next && <input type="hidden" name="next" value={next} />}
            {d.item.essay && d.steps.length > 0 ? (
              <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
                <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>단계 채점 · {d.steps.reduce((a, b) => a + b, 0)}점</legend>
                {d.steps.map((max, i) => (
                  <label key={i} className="p-gr-step">
                    <span>단계 {i + 1}</span>
                    <input type="number" name={`s${i}`} min={0} max={max} step={0.5} defaultValue={scores[i] ?? max} />
                    <span className="p-muted">/ {max}</span>
                  </label>
                ))}
                <p className="p-note">{ai && d.verdict === "pending" ? "Claude 제안을 미리 채워 두었습니다. 고칠 칸만 고치고 채점 완료를 누르세요. " : ""}모든 단계가 만점이면 맞음, 아니면 틀림으로 채점됩니다. 학생은 한 번 더 쓸 수 있습니다.</p>
              </fieldset>
            ) : (
              <div className="p-seg">
                <label><input type="radio" name="verdict" value="correct" defaultChecked={preVerdict === "correct"} required />맞음</label>
                <label><input type="radio" name="verdict" value="wrong" defaultChecked={preVerdict === "wrong"} />틀림</label>
              </div>
            )}

            <fieldset className="p-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
              <legend className="p-kicker" style={{ width: "100%", marginBottom: 6 }}>어디서 — 오답 경로</legend>
              {d.paths.map((p) => (
                <label key={p} className="p-check">
                  <input type="radio" name="path" value={p} defaultChecked={d.wrongPath === p} />
                  <span>{p}</span>
                </label>
              ))}
              <label className="p-field">새 경로 (이 유형의 사전에 더해집니다)<input name="new_path" placeholder="예: 조립제법에서 빈 차수 0을 빠뜨림" /></label>
            </fieldset>

            <label className="p-field">
              학생에게 남기는 한 줄
              <input name="comment" defaultValue={d.comment} maxLength={200} placeholder="둘째 줄에서 부호만 다시 보세요" />
            </label>
            <button className="p-btn p-btn-ember">채점 완료{next ? " · 다음" : ""}</button>
          </form>
        </aside>
      )}
    </div>
  );
}
