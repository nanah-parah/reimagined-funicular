import { requireRole } from "@/lib/platform/session";
import { todayLabel } from "../components/Today";
import { logoutAction } from "../login/actions";
import TeacherMenu from "../components/TeacherMenu";
import Wordmark from "../components/Wordmark";
import CatCheer from "../components/cheer/CatCheer";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole("teacher");
  return (
    <div style={{ minHeight: "100dvh" }}>
      <header className="p-desk-head">
        <Wordmark />
        <TeacherMenu off={me.menuOff} />
        <div className="p-desk-meta">
          <span>{todayLabel()} · {me.name}</span>
          <form action={logoutAction}><button className="p-link-btn">나가기</button></form>
        </div>
      </header>
      {children}
      <CatCheer userId={me.id} desk />
    </div>
  );
}
