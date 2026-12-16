"use server";

import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import {
  MAX_FAILED_ATTEMPTS,
  afterFailure,
  homeFor,
  normalizeLoginId,
  oldLoginId,
  type Role,
} from "@/lib/platform/accounts";

export type LoginState = { message: string; loginId: string };

const WRONG = "아이디나 비밀번호가 맞지 않습니다.";

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const loginId = normalizeLoginId(String(form.get("loginId") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!loginId || !password) return { message: "아이디와 비밀번호를 적어 주세요.", loginId };

  const supabase = await createSupabaseServer();

  // 원장: 이메일과 원장 비밀번호로 들어온다.
  if (loginId.includes("@")) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: loginId, password });
    if (error || !data.user) return { message: WRONG, loginId };
    const { data: p } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (!p) {
      await supabase.auth.signOut();
      return { message: "이 이메일에는 플랫폼 계정이 아직 없습니다.", loginId };
    }
    redirect(homeFor(p.role as Role));
  }

  let admin: ReturnType<typeof createSupabaseAdmin>;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return { message: "서버 설정이 아직 끝나지 않았습니다. 원장님께 알려 주세요.", loginId };
  }
  const find = (id: string) =>
    admin.from("profiles").select("id, role, status, failed_attempts, locked_at").eq("login_id", id).maybeSingle();
  let { data: profile } = await find(loginId);
  // 예전 꼴 학생 아이디(parah-2601)는 번호만 쳐도 들어오게(원장 결정 12-16: 있는 계정은 그대로)
  const old = oldLoginId(loginId);
  if (!profile && old) ({ data: profile } = await find(old));

  if (!profile) return { message: WRONG, loginId };
  if (profile.locked_at) {
    return { message: "5회 이상 틀렸습니다. 모두가 보는 앞에서 부원장님 성대모사를 하세요. 재설정 가능합니다.", loginId };
  }
  if (profile.status !== "active") {
    return { message: "지금은 쉬고 있는 계정입니다. 선생님께 말씀해 주세요.", loginId };
  }

  const { data: authUser } = await admin.auth.admin.getUserById(profile.id);
  const email = authUser.user?.email;
  if (!email) return { message: WRONG, loginId };

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const next = afterFailure(profile.failed_attempts);
    await admin
      .from("profiles")
      .update({
        failed_attempts: next.failed,
        locked_at: next.lock ? new Date().toISOString() : null,
      })
      .eq("id", profile.id);
    if (next.lock) {
      await admin.from("audit_log").insert({
        actor_id: profile.id,
        text: `${loginId} · 비밀번호를 다섯 번 틀려 잠겼습니다`,
      });
      return { message: "5회 이상 틀렸습니다. 모두가 보는 앞에서 부원장님 성대모사를 하세요. 재설정 가능합니다.", loginId };
    }
    const left = MAX_FAILED_ATTEMPTS - next.failed;
    return { message: `${WRONG} ${left}번 더 틀리면 잠깁니다.`, loginId };
  }

  if (profile.failed_attempts > 0) {
    await admin.from("profiles").update({ failed_attempts: 0 }).eq("id", profile.id);
  }
  redirect(homeFor(profile.role as Role));
}

export async function logoutAction() {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
