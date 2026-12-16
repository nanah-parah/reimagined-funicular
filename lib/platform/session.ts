import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { homeFor, type Role, type Status } from "./accounts";
import { canUseMenu, isStaffRole, menuHome, type MenuKey } from "./menus";

export type Me = {
  id: string;
  loginId: string;
  name: string;
  role: Role;
  status: Status;
  mustChange: boolean; // 아직 학원이 준 첫 비밀번호 — 바꾸는 화면으로 먼저 보낸다
  menuOff: string[]; // 원장이 끈 메뉴(선생님만). 비어 있으면 모두 쓴다
};

// 지금 로그인한 사람. 한 요청 안에서는 한 번만 읽는다.
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createSupabaseServer();
  // getClaims: 토큰 서명을 이 자리에서 검증(비대칭 키). Supabase Auth 까지 다녀오지 않아 화면이 빨라진다.
  const { data: auth } = await supabase.auth.getClaims();
  const uid = auth?.claims?.sub;
  if (!uid) return null;
  type P = { id: string; login_id: string; name: string; role: string; status: string; password_set_at?: string | null };
  const first = await supabase.from("profiles").select("id, login_id, name, role, status, password_set_at").eq("id", uid).maybeSingle<P>();
  const error = first.error;
  // SQL(password_set_at 칸) 실행 전이면 예전처럼 — 바꾸라고 하지 않는다
  const data = error ? (await supabase.from("profiles").select("id, login_id, name, role, status").eq("id", uid).maybeSingle<P>()).data : first.data;
  if (!data) return null;
  // 선생님마다 끈 메뉴. menu_off 칸 SQL 을 아직 안 돌렸으면 비워 둔다(모두 쓴다)
  let menuOff: string[] = [];
  if (isStaffRole(data.role)) {
    const m = await supabase.from("profiles").select("menu_off").eq("id", uid).maybeSingle<{ menu_off: string[] | null }>();
    if (!m.error) menuOff = m.data?.menu_off ?? [];
  }
  return {
    id: data.id,
    loginId: data.login_id,
    name: data.name,
    role: data.role as Role,
    status: data.status as Status,
    mustChange: !error && data.role !== "director" && !data.password_set_at,
    menuOff,
  };
});

// 화면과 서버 액션의 문지기. 허용된 역할이 아니면 그 사람의 첫 화면으로 돌려보낸다.
export async function requireRole(...allowed: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me || me.status !== "active") redirect("/login");
  if (me.mustChange) redirect("/password");
  if (!allowed.includes(me.role)) redirect(homeFor(me.role));
  return me;
}

// 메뉴 문지기 — 메뉴마다 layout 에서 부른다. 원장이 이 사람에게 끈 메뉴면 수업(첫 화면)으로 보낸다.
export async function requireMenu(key: MenuKey, ...allowed: Role[]): Promise<Me> {
  const me = await requireRole(...allowed);
  if (!canUseMenu(me.role, me.menuOff, key)) redirect(menuHome(me.role));
  return me;
}
