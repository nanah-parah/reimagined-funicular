import type { Metadata } from "next";

export const metadata: Metadata = { title: "내 반 · parah maths" };

export default function TeacherHome() {
  return (
    <main className="p-main" style={{ maxWidth: 880 }}>
      <section className="p-stack" style={{ gap: 12 }}>
        <div className="p-section-head">
          <h1 className="p-title">내 반</h1>
          <span className="p-note">맡은 반의 학생만 보입니다</span>
        </div>
        <div className="p-empty">
          <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>반 화면은 다음 단계에서 열립니다</span>
          <span className="p-note">원장님이 반을 맡기면 이 자리에 학생과 오늘의 과제가 놓입니다.</span>
        </div>
      </section>
    </main>
  );
}
