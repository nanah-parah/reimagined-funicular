"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {
    message: "",
    loginId: "",
  });

  return (
    <form action={action} className="p-stack" style={{ gap: 16 }}>
      <label className="p-field">
        아이디
        <input
          name="loginId"
          defaultValue={state.loginId}
          placeholder="parah-2601"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      <label className="p-field">
        비밀번호
        <input
          name="password"
          type="password"
          inputMode="text"
          autoComplete="current-password"
          required
        />
      </label>
      <p className="p-alert" role="status" aria-live="polite">
        {state.message}
      </p>
      <button className="p-btn p-btn-ember" disabled={pending}>
        {pending ? "확인하는 중" : "들어가기"}
      </button>
    </form>
  );
}
