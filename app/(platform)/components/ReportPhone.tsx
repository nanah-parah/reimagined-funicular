import type { Ledger, Reader } from "@/lib/platform/ledger";
import { paragraphs } from "@/lib/platform/reportText";

// 학부모(또는 학생)가 휴대폰에서 읽는 월간 보고서 — 네 장. 카톡 이미지 네 장과 같은 순서.
export function splitBody(body: string): [string[], string[]] {
  const ps = paragraphs(body);
  const half = Math.ceil(ps.length / 2);
  return [ps.slice(0, half), ps.slice(half)];
}

export default function ReportPhone({ name, ledger: l, body, reader }: { name: string; ledger: Ledger; body: string; reader: Reader }) {
  const month = `${Number(l.period.slice(5, 7))}월`;
  const [a, b] = splitBody(body);
  const nums: [string, string][] = [
    ["답을 놓은 문항", `${l.items}`],
    ["답을 놓은 날", `${l.days}일`],
    ["처음 시도에 맞힘", `${l.firstTry}%`],
    ["두 번째까지", `${l.final}%`],
  ];
  return (
    <article className="rp">
      <section className="rp-card">
        <header className="rp-head">
          <span className="p-wordmark">parah maths</span>
          <span className="p-label">1 / 4</span>
        </header>
        <div className="p-lead">{month} 학습 보고서</div>
        <h1 className="rp-name">{name}</h1>
        <dl className="rp-nums">
          {nums.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <p className="p-note">앱에 놓은 답으로 센 숫자입니다. 종이로만 푼 문제와 수업 중 풀이는 들어 있지 않습니다.</p>
      </section>

      <section className="rp-card">
        <header className="rp-head"><span className="p-label">유형</span><span className="p-label">2 / 4</span></header>
        <h2 className="rp-h">처음 시도의 정답률이 낮은 유형</h2>
        {l.low.length === 0 ? (
          <p className="p-note">세 문항 이상 푼 유형 가운데 놓친 유형이 없습니다.</p>
        ) : (
          <ul className="rp-bars">
            {l.low.map((t) => (
              <li key={t.code}>
                <span>{t.name || t.code}</span>
                <span className="rp-bar"><i style={{ width: `${Math.max(2, t.rate)}%` }} /></span>
                <b>{t.right} / {t.items}</b>
              </li>
            ))}
          </ul>
        )}
        {l.full.length > 0 && (
          <>
            <h2 className="rp-h">모두 맞힌 유형</h2>
            <p className="rp-chips">{l.full.slice(0, 8).map((t) => <span key={t.code}>{t.name || t.code}</span>)}</p>
          </>
        )}
        <p className="p-note">세 문항 이상 푼 유형만 셉니다. 문항 수가 적은 유형은 한 문항 차이로 크게 달라집니다.</p>
      </section>

      <section className="rp-card">
        <header className="rp-head"><span className="p-label">{reader === "student" ? "선생님 글" : "원장 글"}</span><span className="p-label">3 / 4</span></header>
        {a.map((p, i) => <p key={i} className="rp-p">{p}</p>)}
      </section>

      <section className="rp-card">
        <header className="rp-head"><span className="p-label">이어서</span><span className="p-label">4 / 4</span></header>
        {b.map((p, i) => <p key={i} className="rp-p">{p}</p>)}
        <p className="rp-sign">파라수학 · 010.3975.4975</p>
      </section>
    </article>
  );
}
