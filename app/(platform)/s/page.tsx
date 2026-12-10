import type { Metadata } from "next";
import { getMe } from "@/lib/platform/session";
import { logoutAction } from "../login/actions";

export const metadata: Metadata = { title: "오늘 · parah maths" };

// 오늘 — 과제가 이어지기 전까지는 빈 자리만 정직하게 둔다.
export default async function StudentToday() {
  const me = await getMe();
  return (
    <main>
      <section className="p-pad p-stack" style={{ gap: 4, paddingBottom: 20 }}>
        <div className="p-lead">the desk is set, {me?.name}.</div>
        <h1 className="p-word-m">Today</h1>
        <div className="p-stanza" style={{ marginTop: 6 }}>
          WHAT IS ASKED TONIGHT APPEARS HERE.
        </div>
      </section>

      <section className="p-stack" style={{ padding: "0 24px", gap: 12 }}>
        <div className="p-section-head">
          <h2 className="p-h2">오늘의 과제</h2>
          <span className="p-label">category · due</span>
        </div>
        <div className="p-empty">
          <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>아직 받은 과제가 없습니다</span>
          <span className="p-note">선생님이 과제를 내면 이 자리에 순서대로 놓입니다.</span>
        </div>
      </section>

      <section style={{ padding: "40px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="p-label">{me?.loginId}</span>
        <form action={logoutAction}>
          <button className="p-link-btn">나가기</button>
        </form>
      </section>
    </main>
  );
}
