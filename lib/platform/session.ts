import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { homeFor, type Role, type Status } from "./accounts";

export type Me = {
  id: string;
  loginId: string;
  name: string;
  role: Role;
  status: Status;
};

// 지금 로그인한 사람. 한 요청 안에서는 한 번만 읽는다.
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, login_id, name, role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    loginId: data.login_id,
    name: data.name,
    role: data.role as Role,
    status: data.status as Status,
  };
});

// 화면과 서버 액션의 문지기. 허용된 역할이 아니면 그 사람의 첫 화면으로 돌려보낸다.
export async function requireRole(...allowed: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me || me.status !== "active") redirect("/login");
  if (!allowed.includes(me.role)) redirect(homeFor(me.role));
  return me;
}
