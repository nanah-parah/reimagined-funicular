import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/platform/session";
import { homeFor } from "@/lib/platform/accounts";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "들어가기 · parah maths" };

// 들어가기 — 왼쪽은 숲(먹색) 한 장에 큰 낱말 하나, 오른쪽은 종이에 칸 두 개.
// 휴대폰에서는 숲이 위로 올라가 띠가 된다.
export default async function LoginPage() {
  const me = await getMe();
  if (me && me.status === "active") redirect(homeFor(me.role));

  return (
    <div className="p-login">
      <section className="p-login-art" aria-hidden="true">
        <span className="p-wordmark">parah maths</span>
        <div>
          <div className="p-login-lead">one id, given by hand.</div>
          <p className="p-login-word">enter<i>.</i></p>
          <div className="p-login-stanza">
            THE ACADEMY ISSUES
            <br />
            EVERY KEY.
          </div>
        </div>
        <div className="p-login-foot">
          <span>in-depth mathematics</span>
          <span>student · teacher · director</span>
        </div>
      </section>
      <main className="p-login-form">
        <div>
          <h1>들어가기</h1>
          <p className="p-login-sub">학원에서 받은 아이디로 들어옵니다.</p>
          <div style={{ marginTop: 36 }}>
            <LoginForm />
          </div>
          <p className="p-login-note">
            첫 비밀번호는 생년월일 여섯 자리입니다. 다섯 번 틀리면 잠기고, 선생님이 풀어 드립니다.
          </p>
        </div>
      </main>
    </div>
  );
}
