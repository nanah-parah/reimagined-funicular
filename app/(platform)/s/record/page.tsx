import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseServer } from "@/lib/supabase/server";
import type { Verdict } from "@/lib/platform/grading";
import { dayStrip, splitCode, typeMarks, type TypeMark } from "@/lib/platform/record";
import { allRowsOr } from "@/lib/platform/allRows";

export const metadata: Metadata = { title: "기록 · parah maths" };
export const dynamic = "force-dynamic";

type Row = { item_id: string; verdict: Verdict; created_at: string; items: { parah_code: string } | null };

const short = (day: string) => {
  const [, m, d] = day.split("-");
  return `${Number(m)}.${d}`;
};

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

  const maps = units.map((u) => {
    const list = (types ?? []).filter((t) => t.code.startsWith(`${u}-`));
    const unitName = (list[0]?.unit ?? "").replace(/^\d+\s*/, "") || u;
    return { u, unitName, list };
  });

  return (
    <main style={{ paddingBottom: 24 }}>
      <section className="p-stack" style={{ padding: "22px 24px 0", gap: 12 }}>
        <div className="p-section-head" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <h1 className="p-word-m">record<i>.</i></h1>
          <span className="p-label">{short(strip[0].day)} – {short(strip[strip.length - 1].day)}</span>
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
            <span style={{ fontWeight: 500, fontSize: 15 }}>유형 지도는 첫 답을 제출하면 그려집니다</span>
            <span className="p-note">맞힌 유형은 칠해지고, 두 번 놓친 유형은 다시 오르는 계단으로 표시됩니다.</span>
          </div>
        </section>
      )}

      {maps.map(({ u, unitName, list }) => (
        <section key={u} className="p-stack" style={{ padding: "22px 24px 0", gap: 10 }}>
          <div className="p-section-head">
            <h2 className="p-h2">{unitName} 지도</h2>
            <span className="p-label">{u} · 유형 {list.length}</span>
          </div>
          <div className="p-map">
            {list.map((t) => {
              const mark: TypeMark = marks.get(t.code) ?? "none";
              const letter = splitCode(t.code).mark;
              return (
                <div key={t.code} className="p-map-cell" data-mark={mark} title={t.name} aria-label={`${letter} ${t.name} — ${mark === "solid" ? "맞힘" : mark === "climbing" ? "다시 오르는 중" : "아직"}`}>
                  {letter}
                  {mark === "climbing" && <span className="p-map-sub">다시 오르는 중</span>}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {maps.length > 0 && (
        <div className="p-note" style={{ display: "flex", gap: 16, padding: "10px 24px 0", fontSize: 11 }}>
          <span className="p-map-key"><i data-mark="solid" />맞힘</span>
          <span className="p-map-key"><i data-mark="climbing" />계단 중</span>
          <span className="p-map-key"><i data-mark="none" />아직</span>
        </div>
      )}

      <section className="p-stack" style={{ padding: "22px 24px 0", gap: 0 }}>
        <div className="p-section-head">
          <h2 className="p-h2">채점 완료</h2>
        </div>
        <p className="p-note" style={{ padding: "12px 0", borderBottom: "var(--hair) solid var(--smoke)" }}>
          서술형 채점과 학습 보고서가 돌아오면 이 자리에 놓입니다.
        </p>
      </section>

      <p className="p-note" style={{ padding: "14px 24px 0", fontSize: 11, lineHeight: 1.6 }}>
        이 기록은 나와 선생님만 봅니다. 다른 친구와 견주는 순위는 없습니다.
      </p>
    </main>
  );
}
