import { requireRole } from "@/lib/platform/session";
import { todayLabel } from "../components/Today";
import StudentTabs from "../components/StudentTabs";
import Wordmark from "../components/Wordmark";
import CatCheer from "../components/cheer/CatCheer";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole("student");
  return (
    <div className="p-phone">
      <header className="p-bar">
        <Wordmark />
        <span className="p-label">{todayLabel()}</span>
      </header>
      {children}
      <StudentTabs />
      <CatCheer userId={me.id} />
    </div>
  );
}
