import { redirect } from "next/navigation";

// 학생 카드가 지어지기 전까지 원장 첫 화면은 관리.
export default function DirectorHome() {
  redirect("/d/manage");
}
