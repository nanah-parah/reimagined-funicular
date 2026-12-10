import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { classBoard } from "@/lib/platform/board";
import { ROLE_LABEL } from "@/lib/platform/accounts";
import MyClasses from "../../components/MyClasses";

export const metadata: Metadata = { title: "내 반 · parah maths" };
export const dynamic = "force-dynamic";

// 원장·부원장도 수업한다 — 담당이거나 함께 보는 반을 강사 화면과 같은 모양으로.
export default async function DirectorMyClasses() {
  const me = await requireRole("director", "vice");
  const classes = await classBoard(me.id);
  return (
    <main className="p-main" style={{ maxWidth: 1100 }}>
      <MyClasses
        classes={classes}
        who={ROLE_LABEL[me.role]}
        gradingHref="/d/grading"
        emptyNote="관리 → 반에서 담당 선생님으로 자신을 고르면 그 반이 이 자리에 놓입니다."
      />
    </main>
  );
}
