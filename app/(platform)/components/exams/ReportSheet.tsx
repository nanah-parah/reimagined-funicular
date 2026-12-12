import { fmtScore, gradeLong, pct, type Report } from "@/lib/platform/schoolExam";

// 누적 단원 분석 성적표 — A4 한 장. 항목·배치·계산은 원장 양식(2025 기출성적표) 그대로,
// 마감은 parah: Pretendard, 큰 숫자 Archivo Black, 집중은 입구 숲 사진의 깊은 초록, 나머지는 같은 계열 옅은 농도.
// 종이라 모서리는 곧게. 레드는 쓰지 않는다(메뉴 막대에만).

export type ReportHead = { student: string; grade: string; course: string; scope: string; title: string };
export type Cause = { ref: string; topic: string; name: string };

export default function ReportSheet({ head, rep, causes = [] }: { head: ReportHead; rep: Report; causes?: Cause[] }) {
  const gl = gradeLong(head.grade);
  const term = head.title.replace(/^[중고]\d\s*/, "");
  const sub = [gl, head.course, head.scope].filter(Boolean).join(" · ");
  // 원인 후보: 같은 이름이 다른 문항에서 되풀이되면 '되풀이', 한 번이면 '후보'
  const byName = new Map<string, Cause[]>();
  for (const c of causes) byName.set(c.name, [...(byName.get(c.name) ?? []), c]);
  const hyp = [...byName.entries()].sort((a, b) => b[1].length - a[1].length);

  return (
    <article className="xr-page" aria-label={`${head.student} 성적표`}>
      <header className="xr-top">
        <p><b className="xr-word">parah maths</b> 입시센터</p>
        <p className="xr-top-r">누적 단원 분석 · {head.title}</p>
      </header>

      <section className="xr-who">
        <div>
          <h1>{head.student}</h1>
          <p>{sub}</p>
          <p>기출 {rep.rounds.length}회 · {rep.kinds || "선택형"} {rep.total}문항</p>
        </div>
        <div className="xr-big">
          <p><b>{rep.correct}</b><span>/ {rep.total}</span></p>
          <p>맞힌 문항 / 전체 문항</p>
        </div>
      </section>

      <section className="xr-sec">
        <div className="xr-h"><h2>회차별 결과</h2><span>응시 순서 · 점수는 각 학교 배점 기준</span></div>
        <table className="xr-t xr-rounds">
          <colgroup><col style={{ width: "40%" }} /><col style={{ width: "13%" }} /><col style={{ width: "11%" }} /><col style={{ width: "11%" }} /><col style={{ width: "11%" }} /><col /></colgroup>
          <thead><tr><th>기출</th><th className="xr-n">점수</th><th className="xr-n">문항</th><th className="xr-n">오답</th><th className="xr-n">무응답</th><th>실점 단원</th></tr></thead>
          <tbody>
            {rep.rounds.map((r) => (
              <tr key={r.id}>
                <td>{r.title}</td>
                <td className="xr-n">{fmtScore(r.score)}</td>
                <td className="xr-n">{r.n}</td>
                <td className="xr-n xr-w" data-zero={r.wrong === 0 || undefined}>{r.wrong}</td>
                <td className="xr-n" data-zero={r.blank === 0 || undefined}>{r.blank}</td>
                <td className="xr-letters">{r.lost.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="xr-sec">
        <div className="xr-h"><h2>단원별 누적 오답</h2><span>오답 비율이 높은 순 · 오답에는 무응답 포함</span></div>
        <table className="xr-t xr-units">
          <colgroup><col style={{ width: "5%" }} /><col style={{ width: "31%" }} /><col style={{ width: "10%" }} /><col style={{ width: "10%" }} /><col style={{ width: "11%" }} /><col /></colgroup>
          <thead><tr><th /><th>단원</th><th className="xr-n">출제</th><th className="xr-n">오답</th><th className="xr-n">오답률</th><th aria-hidden="true" /></tr></thead>
          <tbody>
            {rep.units.map((u) => (
              <tr key={u.letter} data-focus={u.focus || undefined}>
                <td className="xr-l">{u.letter}</td>
                <td className="xr-uname">{u.name}</td>
                <td className="xr-n xr-soft">{u.asked}</td>
                <td className="xr-n xr-w">{u.missed}</td>
                <td className="xr-n">{pct(u.rate)}</td>
                <td className="xr-bar"><span><i style={{ width: `${Math.round(u.rate * 100)}%` }} /></span></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td /><td>합계</td><td className="xr-n">{rep.total}</td><td className="xr-n">{rep.missed}</td><td className="xr-n">{pct(rep.total ? rep.missed / rep.total : 0)}</td><td /></tr>
          </tfoot>
        </table>
        <p className="xr-key"><i />집중 단원(출제 3문항 이상인 단원 중 오답 비율 상위 3개) · 오답률 = (오답 + 무응답) / 출제 문항</p>
      </section>

      <section className="xr-sec">
        <div className="xr-h"><h2>자주 틀린 유형</h2><span>같은 유형을 2회 이상 틀린 것만</span></div>
        {rep.topics.length ? (
          <table className="xr-t xr-topics">
            <colgroup><col style={{ width: "28%" }} /><col style={{ width: "20%" }} /><col style={{ width: "11%" }} /><col /></colgroup>
            <thead><tr><th>유형(소단원)</th><th>단원</th><th className="xr-n">틀림/출제</th><th>문항</th></tr></thead>
            <tbody>
              {rep.topics.map((t) => (
                <tr key={t.name}>
                  <td className="xr-tname">{t.name}</td>
                  <td className="xr-soft">{t.unit}</td>
                  <td className="xr-n">{t.missed} / {t.asked}</td>
                  <td className="xr-refs">{t.refs.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="xr-empty">같은 유형을 두 번 이상 틀린 경우가 없습니다.</p>
        )}
      </section>

      {hyp.length > 0 && (
        <section className="xr-sec">
          <div className="xr-h"><h2>오답 경로 후보</h2><span>사전에 등록된 오답 값과 같은 답만 · 확정이 아닌 가설</span></div>
          <table className="xr-t xr-topics">
            <colgroup><col style={{ width: "52%" }} /><col style={{ width: "12%" }} /><col /></colgroup>
            <thead><tr><th>오답 경로</th><th>근거</th><th>문항</th></tr></thead>
            <tbody>
              {hyp.map(([name, list]) => (
                <tr key={name}>
                  <td>{name} 가능성</td>
                  <td className="xr-soft">{list.length >= 2 ? `되풀이 ${list.length}` : "후보 1"}</td>
                  <td className="xr-refs">{list.map((c) => c.ref).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="xr-sec">
        <div className="xr-h"><h2>결과 요약</h2></div>
        <p className="xr-sum">{rep.summary.map((s, i) => (s.b ? <b key={i}>{s.t}</b> : <span key={i}>{s.t}</span>))}</p>
      </section>

      <footer className="xr-foot">
        <p>
          OMR 카드와 서답형 답안에 기재된 답만으로 채점했으며, 풀이 과정은 확인하지 않았습니다.
          {hyp.length ? " 오답 경로 후보는 사전에 등록된 오답 값과 같은 답에만 적은 가설이며, 원인을 단정하지 않습니다." : " 오답 원인은 기재하지 않습니다."}
          {" "}학교마다 배점 체계가 달라 단원 비교는 점수가 아니라 문항 수(오답·무응답 / 출제 문항)로 합니다. 단원 {rep.units.length ? `${rep.units.map((u) => u.letter).sort()[0]}부터 ${rep.units.map((u) => u.letter).sort().at(-1)}까지` : ""}는 소단원을 묶은 것이고, 유형은 소단원 이름이 같은 문항을 묶은 것입니다. 석차·평균은 소수 정원 수업으로 산출하지 않습니다.
        </p>
        <div className="xr-foot-line">
          <span>{gl} · {term}</span>
          <span>parah maths 입시센터 · 중고등 심화수학전문</span>
        </div>
      </footer>
    </article>
  );
}
