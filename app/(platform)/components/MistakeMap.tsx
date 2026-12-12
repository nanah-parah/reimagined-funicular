import Link from "next/link";
import { mistakeMap, type MistakeMap } from "@/lib/platform/causeData";
import { LEVEL_LABEL, READ_LABEL, STEP_ASKS, termLabel, termSpan, type Read } from "@/lib/platform/cause";
import { kstDay } from "@/lib/platform/ledger";
import { deleteMistakeNoteAction, mistakeNoteAction } from "../d/students/actions";

// 학생 › 실수 지도(원장 12-12). 다섯 층의 렌즈로 읽고, 위 층이 아래 층을 덮는다.
//  5 사람(선생님 관찰) · 4 시간 · 3 연결 · 2 계단 · 1 문항(오답 경로 사전)
// 원인은 가설로만 말한다. 근거 수와 반대 근거를 함께 보이고, 사전에 없는 값은 미상으로 둔다.

const md = (d: string) => `${Number(d.slice(5, 7))}.${d.slice(8, 10)}`;
const READS = Object.keys(READ_LABEL) as Read[];
const STEP_NAME = ["숫자", "경계", "뒤집기", "결합"];

function NoteForm({ s, base, term, layer, code = "", cause = "", step, types }: { s: string; base: string; term: string; layer: number; code?: string; cause?: string; step?: number; types?: { code: string; name: string }[] }) {
  return (
    <form action={mistakeNoteAction} className="mm-noteform">
      <input type="hidden" name="student" value={s} />
      <input type="hidden" name="base" value={base} />
      <input type="hidden" name="term" value={term} />
      <input type="hidden" name="layer" value={layer} />
      {step !== undefined ? <input type="hidden" name="step" value={step} /> : null}
      {types ? (
        <select name="code" defaultValue="" aria-label="유형">
          <option value="">유형 없이 · 학생 전체</option>
          {types.map((t) => <option key={t.code} value={t.code}>{t.code} {t.name}</option>)}
        </select>
      ) : (
        <>
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="cause" value={cause} />
        </>
      )}
      <div className="mm-reads">
        {READS.filter((r) => layer === 1 || r !== "agree").map((r, i) => (
          <label key={r}>
            <input type="radio" name="read" value={r} defaultChecked={i === 0} />
            {READ_LABEL[r]}
          </label>
        ))}
      </div>
      <input name="memo" placeholder="수업에서 본 것 한 줄" maxLength={300} aria-label="관찰 메모" />
      <button className="p-btn p-btn-wood">남기기</button>
    </form>
  );
}

export default async function MistakeMap({ s, base, term, ok }: { s: string; base: string; term?: string; ok?: string }) {
  return <MistakeMapView m={await mistakeMap(s, term)} s={s} base={base} term={term} ok={ok} />;
}

export function MistakeMapView({ m, s, base, term, ok }: { m: MistakeMap; s: string; base: string; term?: string; ok?: string }) {
  const href = (t: string) => `${base}/students?s=${s}&tab=mistakes&term=${t}`;
  const span = m.term ? termSpan(m.term) : null;
  const pos = (iso: string) => {
    if (!span) return 50;
    const d = Date.parse(kstDay(iso));
    const a = Date.parse(span[0]);
    const b = Date.parse(span[1]);
    return Math.max(0, Math.min(100, ((d - a) / (b - a)) * 100));
  };
  const lit = { 5: m.notes.length > 0, 4: m.terms.length > 1, 3: m.links.length > 0, 2: m.stairs.length > 0, 1: m.wrongs > 0 } as Record<number, boolean>;
  const unread = m.wrongs - m.read;

  if (m.terms.length === 0 && m.notes.length === 0) {
    return (
      <div className="p-empty">
        <span>아직 틀린 답이 없습니다</span>
        <span className="p-note">오답이 생기면 오답 경로 사전과 맞춰 원인 후보를 붙이고, 이 자리에 학기마다 쌓습니다.</span>
      </div>
    );
  }

  return (
    <div className="mm p-stack" style={{ gap: 30 }}>
      <div className="mm-top">
        <nav className="mm-terms" aria-label="학기">
          {m.terms.map((t) => (
            <Link key={t} href={href(t)} aria-current={m.term === t ? "true" : undefined}>{termLabel(t)}</Link>
          ))}
          {m.terms.length > 1 ? <Link href={href("all")} aria-current={m.term === "" ? "true" : undefined}>전체</Link> : null}
        </nav>
        <ol className="mm-lens" aria-label="렌즈의 다섯 층">
          {[
            [5, "사람", "선생님 관찰"],
            [4, "시간", "회복·망각·학기"],
            [3, "연결", "선수 유형"],
            [2, "계단", "멈춘 단"],
            [1, "문항", "값과 사전"],
          ].map(([n, name, sub]) => (
            <li key={n} data-lit={lit[n as number] ? "" : undefined}>
              <b>{n}</b>
              <span>{name}</span>
              <small>{sub}</small>
            </li>
          ))}
        </ol>
      </div>
      {ok === "note" ? <p className="p-note" role="status">관찰을 남겼습니다. 같은 유형의 가설 위에 놓입니다.</p> : null}

      {/* 5 사람 층 */}
      <section className="mm-layer" data-layer="5">
        <h3 className="mm-h"><b>5</b>선생님 관찰<span>시스템의 가설보다 앞에 놓임</span></h3>
        {m.notes.length ? (
          <ul className="mm-notes">
            {m.notes.map((n) => (
              <li key={n.id}>
                <em>{READ_LABEL[n.read]}</em>
                <span className="mm-notes-what">
                  {n.layer === 2 && n.step !== null ? `계단 STEP ${n.step} ${STEP_NAME[n.step]}` : n.code ? `${n.code} ${n.typeName}` : "학생 전체"}
                  {n.causeName ? ` · ${n.causeName}` : ""}
                </span>
                {n.memo ? <span className="mm-notes-memo">{n.memo}</span> : null}
                <small>{md(kstDay(n.at))}{n.by ? ` · ${n.by}` : ""}</small>
                <form action={deleteMistakeNoteAction}>
                  <input type="hidden" name="student" value={s} />
                  <input type="hidden" name="base" value={base} />
                  <input type="hidden" name="term" value={term ?? ""} />
                  <input type="hidden" name="id" value={n.id} />
                  <button className="mm-x" aria-label="관찰 지우기">지우기</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-note">아직 남긴 관찰이 없습니다. 가설 줄마다, 또는 아래에서 학생 전체에 대해 남깁니다.</p>
        )}
        <details className="mm-more">
          <summary>관찰 남기기 · 유형이나 학생 전체</summary>
          <NoteForm s={s} base={base} term={term ?? ""} layer={1} types={m.types} />
        </details>
      </section>

      {/* 1 문항 층 */}
      <section className="mm-layer" data-layer="1">
        <h3 className="mm-h">
          <b>1</b>원인 가설<span>오답 {m.wrongs}문항 · 원인 후보 {m.read} · 미상 {unread}</span>
        </h3>
        <p className="mm-rule">
          원인은 가설입니다. 근거 하나는 <i data-level="candidate">후보</i>, 다른 문항에서 같은 값이 되풀이되면 <i data-level="repeat">되풀이</i>, 같은 함정이 든 문항을 피해 맞히면 반대 근거가 쌓여 <i data-level="fading">옅어짐</i>. 사전에 없는 값은 미상으로 둡니다.
        </p>
        {m.firstFix.first ? (
          <p className="p-note">첫 답이 틀린 문항 {m.firstFix.first} · 그 가운데 고친 답으로 맞힌 문항 {m.firstFix.fixed}</p>
        ) : null}
        {m.families.length ? (
          <p className="mm-fam">
            {m.families.map((f) => <span key={f.family}><b>{f.family}</b>{f.n}<small>{f.codes}유형</small></span>)}
          </p>
        ) : null}
        {m.hyps.length === 0 ? (
          <p className="p-note">이 학기의 오답은 아직 모두 미상입니다. 사전이 넓어지면 지난 기록도 다시 읽습니다.</p>
        ) : (
          <ul className="mm-hyps">
            {m.hyps.map((h) => (
              <li key={`${h.code} ${h.cause}`} data-level={h.level} data-teacher={h.note ? "" : undefined}>
                {h.note ? (
                  <p className="mm-over">
                    <em>선생님</em>
                    <b>{READ_LABEL[h.note.read]}</b>
                    {h.note.memo ? <span>{h.note.memo}</span> : null}
                    <small>{md(kstDay(h.note.at))}{h.note.by ? ` · ${h.note.by}` : ""}</small>
                  </p>
                ) : null}
                <div className="mm-hyp-head">
                  <i data-level={h.level}>{LEVEL_LABEL[h.level]}</i>
                  <b>{h.causeName || "이름 없는 원인"}</b>
                  <span className="mm-count">근거 {h.evidence.length}{h.against.length ? ` · 반대 ${h.against.length}` : ""}</span>
                </div>
                <p className="mm-type"><code>{h.code}</code>{h.typeName}{h.family ? <small>{h.family}</small> : null}</p>
                {h.how ? <p className="mm-how">값이 나오는 길 · {h.how}</p> : null}
                <div className="mm-strip" aria-hidden="true">
                  {h.evidence.map((e) => <span key={e.attempt_id} style={{ left: `${pos(e.at)}%` }} />)}
                  {h.against.map((c) => <span key={c.item_id} data-against="" style={{ left: `${pos(c.at)}%` }} />)}
                </div>
                <details className="mm-ev">
                  <summary>근거 보기</summary>
                  <ul>
                    {h.evidence.map((e) => (
                      <li key={e.attempt_id}><span>{e.where}</span><code>{e.submitted}</code><small>{md(kstDay(e.at))}</small></li>
                    ))}
                    {h.against.map((c) => (
                      <li key={c.item_id} data-against=""><span>같은 함정이 든 문항을 맞힘</span><small>{md(kstDay(c.at))}</small></li>
                    ))}
                  </ul>
                  <NoteForm s={s} base={base} term={term ?? ""} layer={1} code={h.code} cause={h.cause} />
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2 계단 층 */}
      <section className="mm-layer" data-layer="2">
        <h3 className="mm-h"><b>2</b>계단에서 멈춘 단<span>단마다 묻는 이해가 다름</span></h3>
        {m.stairs.length === 0 ? (
          <p className="p-note">아직 쌍둥이 계단을 오른 기록이 없습니다.</p>
        ) : (
          <>
            <div className="mm-steps">
              {[0, 1, 2, 3].map((n) => {
                const stop = m.stops.find((x) => x.step === n);
                const over = m.stairs.filter((r) => r.top >= n).length;
                return (
                  <div key={n} data-level={stop?.level}>
                    <b>STEP {n}</b>
                    <span>{STEP_NAME[n] === STEP_ASKS[n] ? STEP_NAME[n] : `${STEP_NAME[n]} · ${STEP_ASKS[n]}`}</span>
                    <em>{stop ? `${stop.codes.length}유형에서 멈춤` : "멈춘 유형 없음"}</em>
                    <small>넘어선 유형 {over}</small>
                    {stop ? <i data-level={stop.level}>{LEVEL_LABEL[stop.level]}</i> : null}
                  </div>
                );
              })}
            </div>
            <table className="p-table p-table-tight mm-stairs">
              <tbody>
                {m.stairs.map((r) => (
                  <tr key={r.code}>
                    <th scope="row"><code>{r.code}</code> {r.name}</th>
                    <td className="mm-rungs" aria-label={`오른 단 ${r.top + 1}`}>
                      {[0, 1, 2, 3].map((n) => <span key={n} data-on={n <= r.top ? "" : undefined} data-stop={r.stop === n ? "" : undefined} />)}
                    </td>
                    <td className="p-muted">{r.stop !== null ? `STEP ${r.stop} ${STEP_ASKS[r.stop]}에서 멈춤` : r.top >= 0 ? `STEP ${r.top}까지` : "오르는 중"}</td>
                    <td className="p-mono p-muted">{r.tries}회</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details className="mm-more">
              <summary>계단 층에 관찰 남기기</summary>
              {[0, 1, 2, 3].filter((n) => m.stops.some((x) => x.step === n)).map((n) => (
                <div key={n} className="mm-stepnote">
                  <b>STEP {n} {STEP_NAME[n]}</b>
                  <NoteForm s={s} base={base} term={term ?? ""} layer={2} step={n} />
                </div>
              ))}
              {m.stops.length === 0 ? <p className="p-note">멈춘 단이 있을 때 남깁니다.</p> : null}
            </details>
          </>
        )}
      </section>

      {/* 3 연결 층 · 4 시간 층 */}
      <section className="mm-layer mm-quiet" data-layer="3">
        <h3 className="mm-h"><b>3</b>거슬러 볼 선수 유형</h3>
        {m.links.length ? (
          <ul className="mm-links">
            {m.links.map((l) => (
              <li key={`${l.code}${l.needs}`} data-state={l.state}>
                <code>{l.code}</code><span>먼저</span><code>{l.needs}</code><b>{l.name}</b>
                <small>{l.state === "wrong" ? "이 유형에도 오답" : l.state === "right" ? "이 유형은 맞힘" : "아직 풀지 않음"}{l.why ? ` · ${l.why}` : ""}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-note">되풀이 가설이나 멈춘 단이 있는 유형의 선수 유형이 여기에 나옵니다. 유형 사이 연결이 들어온 단원부터 읽습니다.</p>
        )}
      </section>
      <section className="mm-layer mm-quiet" data-layer="4">
        <h3 className="mm-h"><b>4</b>시간</h3>
        <p className="p-note">{m.terms.length > 1 ? `기록이 있는 학기 ${m.terms.length} · 위에서 학기를 바꿔 견줍니다.` : "학기마다 따로 쌓아 둡니다. 회복 속도와 다시 틀리는 간격은 기록이 더 쌓이면 이 자리에 읽습니다."}</p>
      </section>
    </div>
  );
}
