import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/platform/session";
import { homeFor } from "@/lib/platform/accounts";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "들어가기 · parah maths" };

export default async function LoginPage() {
  const me = await getMe();
  if (me && me.status === "active") redirect(homeFor(me.role));

  return (
    <div className="p-phone">
      <header className="p-bar">
        <span className="p-wordmark">parah maths</span>
      </header>
      <main className="p-pad" style={{ paddingTop: 64 }}>
        <div className="p-lead">one id, given by hand.</div>
        <h1 className="p-word-l" style={{ marginTop: 4 }}>Enter</h1>
        <div className="p-stanza" style={{ marginTop: 10 }}>THE ACADEMY ISSUES EVERY KEY.</div>
        <div style={{ marginTop: 40 }}>
          <LoginForm />
        </div>
        <p className="p-note" style={{ marginTop: 24 }}>
          아이디는 학원에서 드립니다. 첫 비밀번호는 생년월일 여섯 자리이고, 다섯 번 틀리면 잠겨서
          선생님이 풀어 드립니다.
        </p>
      </main>
    </div>
  );
}
