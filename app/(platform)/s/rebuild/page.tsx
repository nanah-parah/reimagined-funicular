import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/platform/session";
import { myLadders } from "@/lib/platform/rebuildData";
import { STEP_NAME } from "@/lib/platform/rebuild";
import { Stair } from "../../components/MyClasses";

export const metadata: Metadata = { title: "오답 다시 풀기 · parah maths" };
export const dynamic = "force-dynamic";

const STATUS = { climbing: "오르는 중", rebuilt: "다시 세움", stuck: "선생님과 함께", "no-seed": "쌍둥이 준비 중" } as const;

// 두 번 놓친 문항마다(유형마다) 계단 하나. 가장 최근에 놓친 것이 위.
export default async function RebuildList() {
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const views = await myLadders(me.id);
  const open = views.filter((v) => v.ladder.status !== "rebuilt");
  const done = views.filter((v) => v.ladder.status === "rebuilt");

  return (
    <main>
      <section className="p-pad p-stack" style={{ gap: 4, paddingBottom: 20 }}>
        <div className="p-lead">{open.length ? "one that slipped, now asked three ways." : "nothing left on the stairs."}</div>
        <h1 className="p-word-m">rebuild<i>.</i></h1>
        <div className="p-stanza" style={{ marginTop: 6 }}>STEP 0 NUMBERS · STEP 1 EDGES · STEP 2 BACKWARDS.</div>
      </section>

      <section className="p-stack" style={{ padding: "0 24px" }}>
        <div className="p-section-head">
          <h2 className="p-h2">오답 계단</h2>
          <span className="p-label">type · step</span>
        </div>
        {views.length === 0 && (
          <div className="p-empty" style={{ marginTop: 12 }}>
            <span style={{ fontWeight: 500, fontSize: 15 }}>아직 두 번 놓친 문항이 없습니다</span>
            <span className="p-note">과제에서 두 번 시도해 놓친 문항이 생기면, 그 유형의 계단이 이 자리에 섭니다.</span>
          </div>
        )}
        {[...open, ...done].map((v) => {
          const l = v.ladder;
          const now = l.status === "climbing" ? l.rungs[l.stage] : null;
          return (
            <Link key={l.code} href={`/s/rebuild/${encodeURIComponent(l.code)}`} className="p-rb-item" data-status={l.status}>
              <span className="p-stack" style={{ gap: 2, minWidth: 0 }}>
                <span className="p-note">{v.where}{l.others ? ` 외 ${l.others}문항` : ""}</span>
                <span style={{ fontWeight: 700, fontSize: 16 }}>{v.name || l.code}</span>
                <Stair ladder={l} />
              </span>
              <span className="p-rb-state">
                {now ? `STEP ${now.step} ${STEP_NAME[now.step]}` : STATUS[l.status]}
              </span>
            </Link>
          );
        })}
      </section>
      <p className="p-note" style={{ padding: "16px 24px" }}>한 단계를 맞히면 다음 단계가 열립니다. STEP 2까지 맞히면 그 유형을 다시 세운 것으로 기록합니다.</p>
    </main>
  );
}
