import { requireMenu } from "@/lib/platform/session";

// 원장이 이 선생님에게 끈 메뉴면 수업으로 보낸다(원장 요청 12-16)
export default async function MenuGate({ children }: { children: React.ReactNode }) {
  await requireMenu("attendance", "director", "vice");
  return children;
}
