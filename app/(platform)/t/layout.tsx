import { requireRole } from "@/lib/platform/session";
import { todayLabel } from "../components/Today";
import { logoutAction } from "../login/actions";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole("teacher");
  return (
    <div style={{ minHeight: "100dvh" }}>
      <header className="p-desk-head">
        <span className="p-wordmark">parah maths</span>
        <nav aria-label="강사 메뉴" className="p-menu">
          <a href="/t" aria-current="page">내 반</a>
        </nav>
        <div className="p-desk-meta">
          <span>{todayLabel()} · {me.name}</span>
          <form action={logoutAction}><button className="p-link-btn">나가기</button></form>
        </div>
      </header>
      {children}
    </div>
  );
}
