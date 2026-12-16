import { requireRole } from "@/lib/platform/session";
import { ROLE_LABEL } from "@/lib/platform/accounts";
import { todayLabel } from "../components/Today";
import DirectorMenu from "../components/DirectorMenu";
import { logoutAction } from "../login/actions";
import Wordmark from "../components/Wordmark";
import CatCheer from "../components/cheer/CatCheer";

export default async function DirectorLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole("director", "vice");
  return (
    <div style={{ minHeight: "100dvh" }}>
      <header className="p-desk-head">
        <Wordmark />
        <DirectorMenu off={me.menuOff} />
        <div className="p-desk-meta">
          <span>{todayLabel()} · {ROLE_LABEL[me.role]}</span>
          <form action={logoutAction}><button className="p-link-btn">나가기</button></form>
        </div>
      </header>
      {children}
      <CatCheer userId={me.id} desk />
    </div>
  );
}
