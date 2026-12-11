"use client";

import { useActionState } from "react";
import { changePasswordAction, type PwState } from "./actions";

export default function PasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePasswordAction, { message: "" });
  return (
    <form action={action} className="p-stack" style={{ gap: 22 }}>
      <label className="p-field">
        새 비밀번호
        <input name="password" type="password" autoComplete="new-password" minLength={6} required />
      </label>
      <label className="p-field">
        한 번 더
        <input name="again" type="password" autoComplete="new-password" minLength={6} required />
      </label>
      <p className="p-alert" role="status" aria-live="polite">{state.message}</p>
      <button className="p-btn p-btn-ember" disabled={pending}>{pending ? "바꾸는 중" : "바꾸고 들어가기"}</button>
    </form>
  );
}
