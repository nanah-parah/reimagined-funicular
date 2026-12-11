import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/platform/session";
import { homeFor } from "@/lib/platform/accounts";
import { logoutAction } from "../login/actions";
import PasswordForm from "./PasswordForm";

export const metadata: Metadata = { title: "비밀번호 정하기 · parah maths" };
export const dynamic = "force-dynamic";

// 첫 로그인 — 학원이 준 비밀번호를 내 것으로 바꾼다. 들어가기 화면과 같은 한 장.
export default async function PasswordPage() {
  const me = await getMe();
  if (!me || me.status !== "active") redirect("/login");
  const first = me.mustChange;

  return (
    <div className="p-login">
      <section className="p-login-art" aria-hidden="true">
        <span className="p-wordmark">parah maths</span>
        <div>
          <div className="p-login-lead">the key was given. now it is yours.</div>
          <p className="p-login-word">keep<i>.</i></p>
          <div className="p-login-stanza">
            A KEY OF
            <br />
            YOUR OWN.
          </div>
        </div>
        <div className="p-login-foot">
          <span>in-depth mathematics</span>
          <span>{me.loginId}</span>
        </div>
      </section>
      <main className="p-login-form">
        <div>
          <h1>{first ? "비밀번호 정하기" : "비밀번호 바꾸기"}</h1>
          <p className="p-login-sub">{first ? `${me.name}, 처음 받은 비밀번호를 내 것으로 바꿔 주세요.` : `${me.name}의 비밀번호를 바꿉니다.`}</p>
          <div style={{ marginTop: 36 }}>
            <PasswordForm />
          </div>
          <p className="p-login-note">여섯 자 이상, 글자와 숫자를 섞어서. 잊으면 선생님이 처음 비밀번호로 되돌려 드립니다.</p>
          {!first ? <p className="p-login-note"><a href={homeFor(me.role)}>← 돌아가기</a></p> : (
            <form action={logoutAction}><button className="p-link-btn p-login-note">다른 아이디로 들어가기</button></form>
          )}
        </div>
      </main>
    </div>
  );
}
