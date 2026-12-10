import { requireRole } from "@/lib/platform/session";
import { todayLabel } from "../components/Today";
import StudentTabs from "../components/StudentTabs";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  await requireRole("student");
  return (
    <div className="p-phone">
      <header className="p-bar">
        <span className="p-wordmark">parah maths</span>
        <span className="p-label">{todayLabel()}</span>
      </header>
      {children}
      <StudentTabs />
    </div>
  );
}
