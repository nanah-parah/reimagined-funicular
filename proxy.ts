import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Next.js 16: 미들웨어가 proxy로 이름이 바뀜(기능 동일).
// /admin 과 플랫폼(/s, /d, /t)에서 세션을 갱신하고, 비로그인 접근을 로그인으로 보낸다.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // getClaims: 비대칭 서명 키면 토큰을 여기서 바로 검증한다(Supabase 까지 왕복 없음). 옛 키면 getUser 와 같다.
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims?.sub ? { id: auth.claims.sub } : null;

  const { pathname } = request.nextUrl;

  // 파라 플랫폼(/s 학생, /d 원장, /t 강사): 로그인 안 했으면 /login. 역할 확인은 각 레이아웃이 한다.
  if (!pathname.startsWith("/admin")) {
    if (!user) return NextResponse.redirect(new URL("/login", request.url));
    return response;
  }

  // 기존 관리자(/admin): 원장만. 학생·강사 계정으로는 열리지 않는다.
  const isLogin = pathname === "/admin/login";
  if (!user && !isLogin) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    const role = profile?.role as string | undefined;
    if (role && role !== "director") {
      const home = role === "student" ? "/s" : role === "teacher" ? "/t" : "/d";
      return NextResponse.redirect(new URL(home, request.url));
    }
    if (isLogin) return NextResponse.redirect(new URL("/admin", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/s/:path*", "/d/:path*", "/t/:path*", "/password"],
};
