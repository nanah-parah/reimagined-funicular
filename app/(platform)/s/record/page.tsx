import type { Metadata } from "next";
import Link from "next/link";
import { InfoTip } from "../../components/InfoTip";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import type { Verdict } from "@/lib/platform/grading";
import { dayStrip, splitCode, typeLabel, typeMarks, type TypeMark } from "@/lib/platform/record";
import { allRowsOr } from "@/lib/platform/allRows";
import { myLadders } from "@/lib/platform/rebuildData";
import { STEP_NAME } from "@/lib/platform/rebuild";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "기록 · parah maths" };
export const dynamic = "force-dynamic";

type Row = { item_id: string; verdict: Verdict; created_at: string; items: { parah_code: string } | null };

const short = (day: string) => {
  const [, m, d] = day.split("-");
  return `${Number(m)}.${d}`;
};

// 계단 아이콘: 붙어 있는 네 단. 칠한 단 = 오른 단계. 윤곽은 한 줄의 계단 선.
function Stair({ mark, done, total }: { mark: TypeMark; done: number; total: number }) {
  const n = Math.max(total, 1);
  const w = 24, h = 16, sw = w / n;
  let d = `M0.5 ${h - 0.5}`;
  for (let k = 0; k < n; k++) {
    const y = h - (h * (k + 1)) / n + 0.5;
    d += ` V${y} H${(k + 1) * sw - (k === n - 1 ? 0.5 : 0)}`;
  }
  d += ` V${h - 0.5} Z`;
  return (
    <svg className="p-stair" data-mark={mark} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {Array.from({ length: n }, (_, k) => {
        const filled = mark === "solid" || (mark === "climbing" && k < done);
        const hh = (h * (k + 1)) / n;
        return filled ? <rect key={k} x={k * sw} y={h - hh} width={sw + 0.3} height={hh} /> : null;
      })}
      <path d={d} />
    </svg>
  );
}

// 계단 단 수 안내: 유형의 깊이에 따라 2·3·4단. 맨 위 단(새로 더해진 단)만 놋쇠로 칠한다.
const LEVELS = [
  { name: "기초", n: 2 },
  { name: "일반", n: 3 },
  { name: "고난도", n: 4 },
] as const;
const STEP_GLOSS = ["수만 바뀐 같은 구조", "조건의 끝자리", "결과에서 거꾸로", "다른 유형과 함께"] as const;

function StairGuide({ n }: { n: number }) {
  const sw = 6, rise = 3.5, h = rise * 4, w = sw * n;
  let d = `M0.5 ${h - 0.5}`;
  for (let k = 0; k < n; k++) d += ` V${h - rise * (k + 1) + 0.5} H${(k + 1) * sw - (k === n - 1 ? 0.5 : 0)}`;
  d += ` V${h - 0.5} Z`;
  return (
    <svg className="p-sguide-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {Array.from({ length: n }, (_, k) => (
        <rect key={k} x={k * sw} y={h - rise * (k + 1)} width={sw + 0.3} height={rise * (k + 1)} data-new={n > 2 && k === n - 1 ? "" : undefined} />
      ))}
      <path d={d} />
    </svg>
  );
}

export default async function StudentRecord() {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const rows = await allRowsOr<Row>(() =>
    supabase
      .from("attempts")
      .select("item_id, verdict, created_at, items(parah_code)")
      .eq("student_id", me.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
  );

  const strip = dayStrip(rows.map((r) => r.created_at), new Date());
  const placedDays = strip.filter((d) => d.placed).length;

  const marks = typeMarks(rows.map((r) => ({ item_id: r.item_id, code: r.items?.parah_code ?? "", verdict: r.verdict })));
  // 오답 다시 풀기의 진행: 다 오르면 맞힘으로
  const climb = new Map<string, { done: number; total: number }>();
  for (const v of await myLadders(me.id)) {
    const L = v.ladder;
    if (L.status === "rebuilt") marks.set(L.code, "solid");
    climb.set(L.code, { done: Math.min(L.stage, L.rungs.length), total: L.rungs.length });
  }
  // 유형마다 계단 단 수: 은행에 STEP 3이 있으면 4단, STEP 2까지면 3단, STEP 1까지면 2단(기초)
  const deep = await allRowsOr<{ parah_code: string; twin_step: number }>(() =>
    createSupabaseAdmin().from("items").select("parah_code, twin_step").in("twin_step", [2, 3]).order("id")
  );
  const topStep = new Map<string, number>();
  for (const r of deep) topStep.set(r.parah_code, Math.max(topStep.get(r.parah_code) ?? 0, r.twin_step));
  const rungsOf = (code: string) => climb.get(code)?.total || (topStep.get(code) ?? 1) + 1;
  // 최근에 놓은 단원부터 셋까지
  const units: string[] = [];
  for (const r of rows) {
    const u = splitCode(r.items?.parah_code ?? "").unit;
    if (u && !units.includes(u)) units.push(u);
    if (units.length === 3) break;
  }
  const { data: types } = units.length
    ? await supabase
        .from("types")
        .select("code, unit, name")
        .or(units.map((u) => `code.like.${u}-%`).join(","))
        .order("code")
    : { data: [] as { code: string; unit: string; name: string }[] };

  // 유형마다 푼 문항 수와 맞힌 문항 수(마지막 판정 기준)
  const tally = new Map<string, { items: Set<string>; right: Set<string> }>();
  for (const r of rows) {
    const code = r.items?.parah_code;
    if (!code) continue;
    const t = tally.get(code) ?? { items: new Set(), right: new Set() };
    t.items.add(r.item_id);
    if (r.verdict === "correct") t.right.add(r.item_id);
    tally.set(code, t);
  }

  // 정답률: 문항마다 처음 낸 답이 맞았는지(교사 화면·교재 쪽의 정답률과 같은 셈). rows 는 최근 것부터라 거꾸로 훑는다.
  const firstSeen = new Set<string>();
  const firstRate = new Map<string, { n: number; right: number }>();
  for (let k = rows.length - 1; k >= 0; k--) {
    const r = rows[k];
    const code = r.items?.parah_code;
    if (!code || firstSeen.has(r.item_id)) continue;
    firstSeen.add(r.item_id);
    const f = firstRate.get(code) ?? { n: 0, right: 0 };
    f.n++;
    if (r.verdict === "correct") f.right++;
    firstRate.set(code, f);
  }

  const maps = units.map((u) => {
    const list = (types ?? []).filter((t) => t.code.startsWith(`${u}-`));
    const unitName = (list[0]?.unit ?? "").replace(/^\d+\s*/, "") || u;
    const count = { solid: 0, climbing: 0, none: 0 };
    for (const t of list) count[marks.get(t.code) ?? "none"]++;
    return { u, unitName, list, count };
  });

  return (
    <main style={{ paddingBottom: 24 }}>
      <section className="p-stack" style={{ padding: "22px 24px 0", gap: 12 }}>
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h1 className="p-word-m">record<i>.</i></h1>
          <span className="p-label">{short(strip[0].day)}~{short(strip[strip.length - 1].day)}</span>
        </div>
        <div className="p-stack" style={{ gap: 6 }}>
          <div className="p-strip" role="img" aria-label={`지난 31일 중 답을 제출한 날 ${placedDays}일`}>
            {strip.map((d, k) => (
              <span key={d.day} data-placed={d.placed} data-today={k === strip.length - 1} title={short(d.day)} />
            ))}
          </div>
          <div className="p-note" style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
            <span>답을 제출한 날 · {placedDays}일</span>
            <span>오늘</span>
          </div>
        </div>
      </section>

      {maps.length === 0 && (
        <section style={{ padding: "22px 24px 0" }}>
          <div className="p-empty">
            <span style={{ fontWeight: 500, fontSize: 15 }}>첫 답을 제출하면 유형마다 표시됩니다</span>
            <span className="p-note">맞힌 유형, 다시 풀 유형, 아직 풀지 않은 유형이 한눈에 보입니다.</span>
          </div>
        </section>
      )}

      {maps.length > 0 && (
        <section className="p-sguide" aria-label="계단 단 수">
          <div className="p-sguide-row">
            <span className="p-label">
              계단 단 수{" "}
              <InfoTip
                label="계단"
                title="오답 계단"
                lines={[
                  "같은 문항을 두 번 놓치면 그 유형에 계단이 생깁니다.",
                  "한 단에 쌍둥이 한 문항, 맞히면 다음 단이 열립니다.",
                  "단 수는 유형마다 다릅니다. 기초 2단, 일반 3단, 고난도 4단입니다.",
                  "마지막 단까지 맞히면 그 유형은 맞힘으로 바뀝니다.",
                ]}
              />
            </span>
            {LEVELS.map((l) => (
              <span key={l.n}>
                <StairGuide n={l.n} />
                <b>{l.name}</b> {l.n}단
                <small>{l.n === 2 ? "숫자·경계" : `+${STEP_NAME[l.n - 1]}`}</small>
              </span>
            ))}
          </div>
          <p className="p-sguide-key">
            {STEP_GLOSS.map((g, k) => (
              <span key={k}>
                <b>{STEP_NAME[k]}</b> {g}
              </span>
            ))}
          </p>
        </section>
      )}

      {maps.map(({ u, unitName, list, count }) => (
        <section key={u} className="p-stack" style={{ padding: "22px 24px 0", gap: 12 }}>
          <div className="p-section-head">
            <h2 className="p-h2">{unitName}</h2>
            <span className="p-label">
              유형 {list.length}{" "}
              <InfoTip
                label="유형 지도"
                align="right"
                title="유형마다 한 줄"
                lines={[
                  "맞힘은 맞힌 문항이 있고 두 번 놓친 문항은 없는 유형입니다.",
                  "다시 풀기는 두 번 놓친 문항이 있어 계단을 오르는 중인 유형입니다. 누르면 다음 단으로 갑니다.",
                  "3/5문항은 답을 낸 다섯 문항 중 지금 맞은 세 문항입니다.",
                  "정답률은 문항마다 처음 낸 답으로 셉니다.",
                ]}
              />
            </span>
          </div>
          <div className="p-tbar" role="img" aria-label={`맞힘 ${count.solid}, 다시 풀기 ${count.climbing}, 아직 ${count.none}`}>
            {count.solid > 0 && <span data-mark="solid" style={{ flexGrow: count.solid }} />}
            {count.climbing > 0 && <span data-mark="climbing" style={{ flexGrow: count.climbing }} />}
            {count.none > 0 && <span data-mark="none" style={{ flexGrow: count.none }} />}
          </div>
          <div className="p-tkey">
              <span><Stair mark="solid" done={4} total={4} />맞힘 {count.solid}</span>
              <span><Stair mark="climbing" done={2} total={4} />다시 풀기 {count.climbing}</span>
              <span><Stair mark="none" done={0} total={4} />아직 {count.none}</span>
            </div>
          <ul className="p-tlist">
            {list.map((t) => {
              const mark: TypeMark = marks.get(t.code) ?? "none";
              const n = tally.get(t.code);
              const c = climb.get(t.code);
              const f = firstRate.get(t.code);
              const body = (
                <>
                  <Stair mark={mark} done={c?.done ?? 0} total={rungsOf(t.code)} />
                  <span className="p-tname">{typeLabel(t.name)}</span>
                  <span className="p-tstate">
                    {mark === "climbing" ? `${c?.done ?? 0}/${rungsOf(t.code)}단 →` : ""}
                    {n && (
                      <small className="p-trate">
                        {n.right.size}/{n.items.size}문항
                        {f && (
                          <>
                            <span aria-label={`정답률 ${f.right}/${f.n}`}>· 정답률 {Math.round((f.right / f.n) * 100)}%</span>
                            <i><i style={{ width: `${(f.right / f.n) * 100}%` }} /></i>
                          </>
                        )}
                      </small>
                    )}
                  </span>
                </>
              );
              return (
                <li key={t.code} data-mark={mark}>
                  {mark === "climbing" ? <Link href={`/s/rebuild/${t.code}`}>{body}</Link> : <div>{body}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="p-note" style={{ padding: "14px 24px 0", fontSize: 11, lineHeight: 1.6 }}>
        이 기록은 나와 선생님만 봅니다. 다른 친구와 견주는 순위는 없습니다.
      </p>
    </main>
  );
}
