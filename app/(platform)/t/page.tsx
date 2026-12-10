import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { classBoard } from "@/lib/platform/board";
import MyClasses from "../components/MyClasses";

export const metadata: Metadata = { title: "Class · parah maths" };
export const dynamic = "force-dynamic";

export default async function TeacherHome() {
  const me = await requireRole("teacher");
  const classes = await classBoard(me.id);
  return (
    <main className="p-main">
      <MyClasses
        classes={classes}
        who={me.name}
        base="/t"
        emptyNote="원장님이 반을 맡기면 이 자리에 학생과 과제가 놓입니다."
      />
    </main>
  );
}
