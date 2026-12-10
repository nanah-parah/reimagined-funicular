import "server-only";
import { createClient } from "@supabase/supabase-js";

// 서비스 키 클라이언트 — 서버 전용. RLS를 건너뛰므로, 부르기 전에 반드시 역할을 확인한다.
// 계정 발급(auth.admin), 로그인 잠금 기록, 관리 화면의 쓰기에만 쓴다.
// SUPABASE_SERVICE_ROLE_KEY 는 Vercel 환경 변수에만 둔다. NEXT_PUBLIC_ 을 붙이지 않는다.
export function createSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY 가 설정되지 않았습니다.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
