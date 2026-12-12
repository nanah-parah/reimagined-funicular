import type { Metadata } from "next";
import Link from "next/link";
import Mast from "../../../components/Mast";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { COURSES } from "@/lib/platform/courses";
import { saveUnitsAction } from "../actions";
import "../../../components/exams/exams.css";

export const metadata: Metadata = { title: "단원 묶음 · parah maths" };
export const dynamic = "force-dynamic";

// 성적표의 단원 A, B, C… — 과정마다 소단원을 묶은 학원 단원을 순서대로 한 줄에 하나.
export default async function UnitsPage({ searchParams }: { searchParams: Promise<{ c?: string; ok?: string }> }) {
  await requireRole("director", "vice");
  const sp = await searchParams;
  const course = COURSES.some((c) => c.name === sp.c) ? sp.c! : "공통수학2";
  const { data } = await createSupabaseAdmin().from("exam_units").select("course, ord, name").order("ord");
  const rows = (data ?? []) as { course: string; ord: number; name: string }[];
  const mine = rows.filter((r) => r.course === course);
  const has = new Set(rows.map((r) => r.course));
  return (
    <div className="p-desk">
      <Mast word="units" title="단원 묶음" note="성적표의 단원 A, B, C… 의 이름과 순서" />
      <main className="p-main" style={{ maxWidth: 820 }}>
        <nav className="xm-row" style={{ fontSize: 13 }}>
          <Link className="p-link-btn" href="/d/exams">‹ 학교 기출</Link>
          {sp.ok && <span className="p-muted" role="status">저장했습니다</span>}
        </nav>
        <nav className="xm-who" aria-label="과정">
          {COURSES.map((c) => (
            <Link key={c.name} href={`/d/exams/units?c=${encodeURIComponent(c.name)}`} aria-current={c.name === course ? "page" : undefined} data-done={has.has(c.name) || undefined}>{c.name}</Link>
          ))}
        </nav>
        <form action={saveUnitsAction} className="p-form" style={{ gap: 12 }}>
          <input type="hidden" name="course" value={course} />
          <label className="p-field">
            {course} · 한 줄에 단원 하나, 위에서부터 A, B, C…
            <textarea className="p-area" name="names" rows={Math.max(8, mine.length + 2)} defaultValue={mine.map((r) => r.name).join("\n")} placeholder={"집합과 부분집합\n집합의 연산\n명제"} />
          </label>
          <p className="p-note">이름을 바꾸면 이미 등록한 기출 문항의 단원과 어긋날 수 있습니다. 바꾼 뒤에는 기출 고치기에서 단원을 다시 고릅니다. 순서만 바꾸는 것은 괜찮습니다.</p>
          <button className="p-btn p-btn-ember" style={{ alignSelf: "flex-start" }}>저장</button>
        </form>
      </main>
    </div>
  );
}
