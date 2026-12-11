"use server";

import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getMe } from "@/lib/platform/session";
import { homeFor } from "@/lib/platform/accounts";
import { passwordProblem } from "@/lib/platform/password";

export type PwState = { message: string };

// 내 비밀번호 바꾸기 — 로그인한 그 사람의 세션으로 바꾼다(남의 것은 못 바꾼다).
export async function changePasswordAction(_prev: PwState, form: FormData): Promise<PwState> {
  const me = await getMe();
  if (!me || me.status !== "active") redirect("/login");
  const pw = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  const problem = passwordProblem(pw, again);
  if (problem) return { message: problem };

  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { message: error.message.includes("same") ? "지금 비밀번호와 같습니다. 다른 것으로 정해 주세요." : "바꾸지 못했습니다. 한 번 더 해 주세요." };

  const admin = createSupabaseAdmin();
  await admin.from("profiles").update({ password_set_at: new Date().toISOString() }).eq("id", me.id);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `${me.loginId} — 비밀번호를 바꿨습니다` });
  redirect(homeFor(me.role));
}
