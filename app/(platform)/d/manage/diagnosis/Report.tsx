// 학습성향 사전 진단 결과지 — 원장 관리 화면(파라 플랫폼 디자인).
// 문항·섹션 이름은 응답과 함께 저장된 문항지(lib/diagnosis/sheet.ts)에서 읽는다.
// 그래서 진단 문항을 고치거나 판을 올려도 이 화면은 손대지 않는다. 점수는 제출할 때 서버가 계산해 둔 값 그대로.

import "./diagnosis.css";
import type { FormSheet } from "@/lib/diagnosis/sheet";
import type { Band, DimensionScore, Reliability } from "@/lib/scoring";
import { bandLabel, reliabilityText } from "@/lib/scoring";
import type { AuxScores, CellScore } from "@/lib/scoringV2";

export type DiagnosisRow = {
  id: string;
  created_at: string;
  version?: string | null;
  student_name: string;
  school: string;
  grade: string;
  school_level?: string | null;
  guardian_name?: string | null;
  answers: Record<string, number | string>;
  dimension_scores: DimensionScore[];
  aux_scores?: AuxScores | null;
  reliability: Reliability;
  top_strengths: string[];
  top_gaps: string[];
  situation?: Record<string, string> | null;
  open_answers: string[] | Record<string, string | boolean> | null;
  answered: number;
  total: number;
  admin_memo: string;
  recommendation: string;
};

export type LevelAverage = { n: number; byDim: Record<string, number> } | null;

const LEVEL: Record<string, string> = { 초: "초등", 중: "중등", 고: "고등" };
const INTERP_KEY: Record<Band, "hi" | "mid" | "lo"> = { high: "hi", mid: "mid", low: "lo" };
const REL_WORD: Record<string, string> = { good: "양호", minor: "경미", warn: "주의", none: "미점검" };

export function dayText(iso: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date(iso)).replace(/-/g, ".");
}

function answerText(a: number | string | undefined) {
  if (a === "na") return { text: "해당 없음", muted: true };
  if (typeof a === "number") return { text: String(a), muted: false };
  return { text: "미응답", muted: true };
}

function openValue(row: DiagnosisRow, id: string): string | boolean | undefined {
  const o = row.open_answers;
  if (!o) return undefined;
  if (Array.isArray(o)) return o[Number(id)];
  return o[id];
}

function situationApplies(only: "elemMid" | "high" | undefined, level: string | null | undefined) {
  if (!only) return true;
  if (!level) return false;
  return only === "high" ? level === "고" : level !== "고";
}

function Cell({ c }: { c: CellScore }) {
  return (
    <div className="dg-cell">
      <span className="dg-cell-k">{c.label}</span>
      <span className="dg-track dg-track-thin" aria-hidden="true">
        {c.idx !== null && <i style={{ width: `${c.idx}%` }} />}
      </span>
      <span className="dg-cell-v">
        {c.idx === null ? "·" : c.idx}
        <small>{c.cnt}/{c.total}</small>
      </span>
    </div>
  );
}

export default function Report({ row, sheet, avg }: { row: DiagnosisRow; sheet: FormSheet; avg: LevelAverage }) {
  const dimInfo = new Map(sheet.dims.map((d) => [d.name, d]));
  const modInfo = new Map(sheet.modules.map((m) => [m.id, m]));
  const refs = sheet.items.filter((it) => it.ref);
  const situation = sheet.situation.filter((q) => situationApplies(q.only, row.school_level));
  const aux = row.aux_scores;
  const level = row.school_level ? LEVEL[row.school_level] ?? row.school_level : "";

  return (
    <article className="dg-sheet" aria-label={`${row.student_name} 학습성향 사전 진단 결과지`}>
      <header className="dg-head">
        <div>
          <p className="dg-kick">학습성향 사전 진단 · {sheet.version}</p>
          <h2 className="dg-name">{row.student_name}</h2>
          <p className="dg-sub">{[row.school, level ? `${level} ${row.grade}` : row.grade].filter(Boolean).join(" · ")}</p>
        </div>
        <dl className="dg-meta">
          <div><dt>응답일</dt><dd>{dayText(row.created_at)}</dd></div>
          {row.guardian_name ? <div><dt>보호자</dt><dd>{row.guardian_name}</dd></div> : null}
          <div><dt>척도 응답</dt><dd>{row.answered}<small>/ {row.total}</small></dd></div>
          <div><dt>응답 신뢰도</dt><dd className={`dg-rel dg-rel-${row.reliability.level}`}>{REL_WORD[row.reliability.level] ?? "·"}</dd></div>
        </dl>
      </header>

      <section className="dg-sec">
        <div className="dg-sec-h">
          <h3>성향 프로파일</h3>
          <span>보완 0~40 · 보통 40~65 · 강점 65~100{avg ? ` · 세로선은 같은 학교급 ${avg.n}명 평균` : ""}</span>
        </div>
        <div className="dg-dims">
          {row.dimension_scores.map((d) => {
            const info = dimInfo.get(d.name);
            const interp = d.insufficient
              ? "응답한 문항이 절반에 못 미쳐 이 차원은 점수로 읽지 않습니다."
              : info?.interp?.[INTERP_KEY[d.band]] ?? "";
            const avgX = avg?.byDim[d.name];
            return (
              <div className="dg-dim" key={d.name}>
                <div className="dg-dim-top">
                  <span className="dg-dim-name">
                    {d.name}
                    <em>{d.en || info?.en}</em>
                  </span>
                  <span className={`dg-band dg-band-${d.insufficient ? "none" : d.band}`}>
                    {d.insufficient ? "응답 부족" : <>{bandLabel(d.band)} <b>{d.idx}</b></>}
                  </span>
                </div>
                <span className="dg-track" aria-hidden="true">
                  <s style={{ left: "40%" }} />
                  <s style={{ left: "65%" }} />
                  {!d.insufficient && <i className={`dg-fill-${d.band}`} style={{ width: `${d.idx}%` }} />}
                  {avgX !== undefined && <u style={{ left: `${avgX}%` }} />}
                </span>
                {sheet.metacogDim === d.name && aux?.metacog?.length ? (
                  <div className="dg-sub-groups">
                    {aux.metacog.map((g) => (
                      <span key={g.key}>{g.label} <b>{g.idx === null ? "·" : g.idx}</b></span>
                    ))}
                  </div>
                ) : null}
                <p className="dg-interp">
                  {interp}
                  {d.total ? <small> 응답 {d.cnt}/{d.total}{d.na ? ` · 해당 없음 ${d.na}` : ""}</small> : null}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {aux?.modules?.length ? (
        <section className="dg-sec">
          <div className="dg-sec-h">
            <h3>보조 지표</h3>
            <span>여덟 차원에 더하지 않습니다 · 칸마다 0~100 · 라벨 없이 모양만</span>
          </div>
          <div className="dg-mods">
            {aux.modules.map((m) => {
              const info = modInfo.get(m.id);
              return (
                <div className="dg-mod" key={m.id}>
                  <p className="dg-mod-h">{m.name}<em>{info?.en}</em></p>
                  {info?.note ? <p className="dg-note">{info.note}</p> : null}
                  {m.cells.map((c) => <Cell key={c.key} c={c} />)}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="dg-sec dg-two">
        <div>
          <div className="dg-sec-h"><h3>요약 · 상담 활용</h3></div>
          <dl className="dg-rows">
            <div><dt>두드러진 강점</dt><dd>{row.top_strengths.join(" · ") || "·"}<small>수업 설계의 출발점</small></dd></div>
            <div><dt>우선 보완점</dt><dd>{row.top_gaps.join(" · ") || "·"}<small>초기 수업에서 먼저 다룰 영역</small></dd></div>
            <div><dt>응답 신뢰도</dt><dd>{reliabilityText(row.reliability)}</dd></div>
          </dl>
          <p className="dg-note" style={{ marginTop: 10 }}>프로파일은 상담의 출발점입니다. 가져온 교재의 풀이와 대화로 확인합니다.</p>
        </div>
        {situation.length || refs.length ? (
          <div>
            <div className="dg-sec-h"><h3>공부 상황</h3></div>
            <dl className="dg-rows">
              {situation.map((q) => {
                const v = row.situation?.[q.id];
                return <div key={q.id}><dt>{q.label}</dt><dd className={v ? undefined : "dg-muted"}>{v ? v.replace(/–/g, "~") : "미응답"}</dd></div>;
              })}
              {refs.map((r) => {
                const a = answerText(row.answers?.[r.id]);
                return <div key={r.id}><dt>참고 · {r.t}</dt><dd className={a.muted ? "dg-muted" : undefined}>{a.muted ? a.text : `${a.text} / 5`}</dd></div>;
              })}
            </dl>
          </div>
        ) : null}
      </section>

      <section className="dg-sec">
        <div className="dg-sec-h"><h3>자유 서술</h3><span>학생이 쓴 그대로</span></div>
        <div className="dg-open">
          {sheet.open.map((b) => {
            const none = b.none ? openValue(row, b.none.id) === true : false;
            return (
              <div className="dg-oq" key={b.fields[0]?.id ?? b.label}>
                <p className="dg-oq-q">{b.label}</p>
                {none ? (
                  <p className="dg-oq-a dg-muted">없다고 답함 · {b.none!.label}</p>
                ) : (
                  b.fields.map((f) => {
                    const v = openValue(row, f.id);
                    const text = typeof v === "string" ? v.trim() : "";
                    return (
                      <div key={f.id}>
                        {f.label ? <p className="dg-oq-sub">{f.label}</p> : null}
                        <p className={text ? "dg-oq-a" : "dg-oq-a dg-muted"}>{text || "쓰지 않음"}</p>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="dg-print-only dg-sec dg-two">
        <div>
          <div className="dg-sec-h"><h3>권장 수업 방향</h3></div>
          <p className="dg-oq-a">{row.recommendation?.trim() || "·"}</p>
        </div>
        <div>
          <div className="dg-sec-h"><h3>원장 메모</h3></div>
          <p className="dg-oq-a">{row.admin_memo?.trim() || "·"}</p>
        </div>
      </section>

      <section className="dg-sec dg-items">
        <div className="dg-sec-h">
          <h3>문항별 응답</h3>
          <span>학생이 고른 값 1~5 · 역채점 문항은 채점할 때 6에서 뺀 값을 씁니다</span>
        </div>
        <table className="dg-table">
          <thead>
            <tr>
              <th scope="col" style={{ width: "16%" }}>섹션</th>
              <th scope="col">문항</th>
              <th scope="col" style={{ width: "9%" }}>응답</th>
              <th scope="col" style={{ width: "8%" }}>채점</th>
              <th scope="col" style={{ width: "20%" }}>소속</th>
            </tr>
          </thead>
          <tbody>
            {sheet.items.map((it, i) => {
              const a = answerText(row.answers?.[it.id]);
              const first = i === 0 || sheet.items[i - 1].sec !== it.sec;
              return (
                <tr key={it.id} className={first ? "dg-first" : undefined}>
                  <td className="dg-muted">{first ? it.sec : ""}</td>
                  <td>{it.t}</td>
                  <td className={a.muted ? "dg-muted" : "dg-num"}>{a.text}</td>
                  <td className="dg-muted">{it.rev}</td>
                  <td className="dg-muted">{it.belong}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <footer className="dg-method">
        <p className="dg-kick">방법론 · 한계</p>
        <p>{sheet.method}</p>
        <p className="dg-foot"><span>parah maths</span><span>학습성향 사전 진단 · 대외비</span></p>
      </footer>
    </article>
  );
}
