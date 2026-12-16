import { EL_HAN, EL_KO, GROUPS, type Cell, type Reading, tenGod } from "@/lib/platform/saju";
import { josa } from "@/lib/platform/accounts";
import { AI_ASK, AI_ASOF, AI_HORIZON, AI_LANDSCAPE, CLAUDE_VIEW, DAY, DAY_AI, DAY_CAREER, DIRECTOR_SEES, EL_POWER, GROUP, GROUP_AI, GROUP_CAREER, STRENGTH, WITH_DIRECTOR } from "@/lib/platform/sajuText";

// 학생 성향 참고용 사주 한 장(원장 12-16). 원장 관리 화면에서만 그린다.
// 원국 판(네 기둥) → 오행 → 일간 · 십성 · 힘 → 원장님과 함께.

function Glyph({ c, big }: { c: Cell; big?: boolean }) {
  return (
    <span className={`sj-glyph sj-el${c.el}${big ? " sj-glyph-day" : ""}`}>
      <b lang="zh-Hant">{c.han}</b>
      <small>{c.ko}{EL_KO[c.el]}</small>
    </span>
  );
}

export function SajuBoard({ r, compact }: { r: Reading; compact?: boolean }) {
  return (
    <div className={compact ? "sj-board sj-board-compact" : "sj-board"} role="table" aria-label="원국">
      {r.columns.map((col) => (
        <div key={col.label} className="sj-col" role="row">
          <span className="sj-col-label" role="columnheader">{col.label}주</span>
          {col.top ? (
            <>
              <span className="sj-god">{col.top.god}</span>
              <Glyph c={col.top} big={col.label === "일"} />
              <Glyph c={col.bottom} />
              <span className="sj-god">{col.bottom.god}</span>
            </>
          ) : (
            <span className="sj-col-empty">시각<br />모름</span>
          )}
        </div>
      ))}
    </div>
  );
}

export function Elements({ r }: { r: Reading }) {
  return (
    <div className="sj-els" aria-label="오행 분포">
      {r.elCount.map((n, i) => (
        <div key={i} className={`sj-el sj-el${i}`}>
          <span className="sj-el-name"><b lang="zh-Hant">{EL_HAN[i]}</b>{EL_KO[i]}</span>
          <span className="sj-el-dots" aria-label={`${n}개`}>
            {n === 0 ? <em>없음</em> : Array.from({ length: n }, (_, k) => <i key={k} />)}
          </span>
        </div>
      ))}
    </div>
  );
}

// "목(계획을 세우고 앞으로 뻗는 힘), 화(드러내고 표현하는 열기)" + 이/가 — 괄호 안 마지막 글자로 고른다
function elWords(list: number[]) {
  const s = list.map((i) => `${EL_KO[i]}(${EL_POWER[i]})`).join(", ");
  const inner = EL_POWER[list[list.length - 1]];
  return s + josa(inner, ["이", "가"]).slice(inner.length);
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="sj-row">
      <span className="sj-row-label">{label}</span>
      <div className="sj-row-body">{children}</div>
    </div>
  );
}

export default function SajuCard({ name, r, dir, consentOn, hope = "" }: { name: string; r: Reading; dir: Reading | null; consentOn: string; hope?: string }) {
  const day = DAY[r.dayStem];
  // 셋 이상인 무리. 없으면 홀로 가장 많은 무리 하나. 가장 많은 무리가 여럿이면 고르게 퍼진 것으로 본다
  const many = r.groupCount.map((n, i) => [n, i]).filter(([n]) => n >= 3).map(([, i]) => i);
  const top = Math.max(...r.groupCount);
  const tops = r.groupCount.map((n, i) => [n, i]).filter(([n]) => n === top).map(([, i]) => i);
  const manyOrTop = many.length ? many : tops.length === 1 ? tops : [];
  const lead = many.length === 1 ? many[0] : many.length > 1 ? many.reduce((a, b) => (r.groupCount[b] > r.groupCount[a] ? b : a)) : tops.length === 1 ? tops[0] : null;
  const none = r.groupCount.map((n, i) => [n, i]).filter(([n]) => n === 0).map(([, i]) => i);
  const elMany = r.elCount.map((n, i) => [n, i]).filter(([n]) => n >= 3).map(([, i]) => i);
  const elNone = r.elCount.map((n, i) => [n, i]).filter(([n]) => n === 0).map(([, i]) => i);

  const toDir = dir ? tenGod(r.dayStem, dir.dayStem).group : null;
  const fromDir = dir ? tenGod(dir.dayStem, r.dayStem).group : null;
  // 원장님에게 넉넉하고 학생에게 모자란 결(수업의 매력) / 학생에게 넉넉하고 원장님에게 드문 결
  const rich = (a: number, b: number) => (a >= 3 && b <= 1) || (a >= 2 && b === 0);
  const fills = dir ? [0, 1, 2, 3, 4].filter((i) => rich(dir.elCount[i], r.elCount[i])) : [];
  const brings = dir ? [0, 1, 2, 3, 4].filter((i) => rich(r.elCount[i], dir.elCount[i])) : [];

  return (
    <article className="sj-card">
      <header className="sj-head">
        <div>
          <h2 className="p-title">{name}</h2>
          <p className="sj-sub">
            <span lang="zh-Hant">{day.name}</span> · {day.image}
          </p>
        </div>
        <span className="p-note">동의 {consentOn.replaceAll("-", ".")} · 원장님만 봅니다</span>
      </header>

      <div className="sj-top">
        <SajuBoard r={r} />
        <Elements r={r} />
      </div>
      {r.saju.notes.map((n) => <p key={n} className="p-note">{n}</p>)}

      <section className="sj-sec">
        <h3 className="sj-kicker">일간 · {day.name}</h3>
        <Row label="배움의 결">{day.grain}</Row>
        <Row label="수업에서">{day.teach}</Row>
        <Row label="살필 것">{day.watch}</Row>
      </section>

      <section className="sj-sec">
        <h3 className="sj-kicker">십성 · 무엇으로 움직이는가</h3>
        <div className="sj-groups" aria-label="십성 다섯 무리">
          {GROUPS.map((g, i) => (
            <span key={g} className={manyOrTop.includes(i) ? "on" : r.groupCount[i] === 0 ? "off" : undefined}>
              {g}<b>{r.groupCount[i]}</b>
            </span>
          ))}
        </div>
        {manyOrTop.length === 0 && (
          <Row label="고르게 퍼짐">
            <p>{tops.map((i) => GROUPS[i]).join(", ")}이 {top}씩으로 한 무리에 쏠리지 않았습니다. 한 가지 방식보다 여러 길을 섞어 줄 때 잘 맞습니다.</p>
            <p className="sj-teach">설명 듣기, 직접 풀기, 말로 꺼내기를 한 시간 안에 고루 섞어 봅니다.</p>
          </Row>
        )}
        {manyOrTop.map((i) => (
          <Row key={i} label={`${GROUPS[i]} ${many.length ? "많음" : "가장 많음"}`}>
            <p>{GROUP[i].many}</p>
            <p className="sj-teach">{GROUP[i].manyTeach}</p>
          </Row>
        ))}
        {none.map((i) => (
          <Row key={i} label={`${GROUPS[i]} 없음`}>
            <p>{GROUP[i].none} <span className="sj-teach">{GROUP[i].noneTeach}</span></p>
          </Row>
        ))}
      </section>

      <section className="sj-sec">
        <h3 className="sj-kicker">힘과 오행</h3>
        <Row label={`일간의 힘 · ${r.strength.label}`}>{STRENGTH[r.strength.label]}</Row>
        {elMany.length > 0 && (
          <Row label="넉넉한 오행">{elWords(elMany)} 두드러집니다. 이 힘으로 먼저 문을 엽니다.</Row>
        )}
        {elNone.length > 0 && (
          <Row label="비어 있는 오행">{elWords(elNone)} 보이지 않습니다. 이 결은 수업의 짜임으로 채워 줍니다.</Row>
        )}
      </section>

      <section className="sj-sec">
        <h3 className="sj-kicker">진로 · 결이 편하게 쓰이는 일</h3>
        <Row label="일하는 결">
          <p>{DAY_CAREER[r.dayStem].way}에서 타고난 결이 편하게 쓰입니다.{lead !== null ? ` ${GROUPS[lead]}이 두드러져 ${GROUP_CAREER[lead].way}에서 힘이 납니다.` : ""}</p>
        </Row>
        <Row label="이어 볼 계열">
          <p className="sj-fields"><span>일간에서</span>{DAY_CAREER[r.dayStem].fields.join(" · ")}</p>
          {lead !== null && <p className="sj-fields"><span>{GROUPS[lead]}에서</span>{GROUP_CAREER[lead].fields.join(" · ")}</p>}
        </Row>
        <Row label="AI 시대로 이어 보면">
          <p>{DAY_AI[r.dayStem].keep}{lead !== null ? ` ${GROUP_AI[lead]}` : ""}</p>
        </Row>
        <Row label={`${AI_HORIZON}년을 내다보면`}>
          <p className="sj-fields"><span>지금의 계열</span>{DAY_CAREER[r.dayStem].fields.slice(0, 3).join(" · ")}</p>
          <p className="sj-fields"><span>막 생겨나는 일</span>{DAY_AI[r.dayStem].soon.join(" · ")}</p>
          <p className="sj-fields"><span>10년 뒤 일의 모양</span>{DAY_AI[r.dayStem].later}</p>
          <p className="sj-src">막 생겨나는 일은 채용과 연구에서 이름이 붙기 시작한 일, 10년 뒤 일의 모양은 Claude의 추론입니다.</p>
        </Row>
        <Row label="고교 과목과 학과로">
          <p className="sj-fields"><span>들어 볼 과목</span>{DAY_AI[r.dayStem].subjects.join(" · ")}</p>
          <p className="sj-fields"><span>이어지는 학과</span>{DAY_AI[r.dayStem].majors.join(" · ")}</p>
        </Row>
        {hope && <Row label="학생이 적은 희망">{hope}</Row>}
        <Row label="상담에서 물어볼 것">
          <p>{DAY_CAREER[r.dayStem].ask}</p>
          {lead !== null && <p>{GROUP_CAREER[lead].ask}</p>}
          <p>{AI_ASK}</p>
          <p className="sj-teach">계열은 정해 주는 답이 아니라 물음을 여는 재료입니다. 학생의 대답과 수업에서 본 모습으로 좁혀 갑니다.</p>
        </Row>
        <details className="sj-land">
          <summary>Claude가 보는 10년 뒤 · 추론</summary>
          <p className="sj-src">보고서가 아니라 여러 자료를 읽고 세운 가설입니다. 해마다 다시 봅니다.</p>
          <ol>{CLAUDE_VIEW.map((t) => <li key={t}>{t}</li>)}</ol>
        </details>
        <details className="sj-land">
          <summary>지금의 직업 지형 · {AI_ASOF} 자료</summary>
          <ul>{AI_LANDSCAPE.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      </section>

      {dir && toDir !== null && fromDir !== null ? (
        <section className="sj-sec sj-with">
          <h3 className="sj-kicker">원장님과 함께 · {DAY[dir.dayStem].name} × {day.name}</h3>
          <Row label={`학생에게 원장님은`}>
            <p><b>{WITH_DIRECTOR[toDir].role}.</b> {WITH_DIRECTOR[toDir].charm}</p>
            <p className="sj-teach">{WITH_DIRECTOR[toDir].care}</p>
          </Row>
          {fills.length > 0 && (
            <Row label="수업의 매력">
              원장님에게 넉넉한 {elWords(fills)} 이 학생에게는 모자랍니다. 원장님 수업의 그 결이 학생에게는 낯설고도 끌리는 자리입니다.
            </Row>
          )}
          {brings.length > 0 && (
            <Row label="학생이 가져오는 것">
              이 학생에게는 원장님에게 드문 {elWords(brings)} 넉넉합니다. 수업에서 그 힘을 마음껏 꺼내게 하면 서로가 넓어집니다.
            </Row>
          )}
          <Row label="원장님에게 이 학생은">{DIRECTOR_SEES[fromDir]}</Row>
        </section>
      ) : (
        <p className="p-note">원장님 생년월일을 적으면 「원장님과 함께」가 이어집니다.</p>
      )}

      <p className="sj-foot">
        해와 달은 절입 시각, 날은 한국 날짜, 시는 30분 보정으로 셉니다. 사주는 아이를 읽는 여러 눈 가운데 하나일 뿐, 수업에서 직접 본 모습이 언제나 먼저입니다.
      </p>
    </article>
  );
}
