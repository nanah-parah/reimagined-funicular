import { requireRole } from "@/lib/platform/session";
import { todayLabel } from "../components/Today";
import StudentTabs from "../components/StudentTabs";
import Wordmark from "../components/Wordmark";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  await requireRole("student");
  return (
    <div className="p-phone">
      <header className="p-bar">
        <Wordmark />
        <span className="p-label">{todayLabel()}</span>
      </header>
      {children}
      <StudentTabs />
    </div>
  );
}
