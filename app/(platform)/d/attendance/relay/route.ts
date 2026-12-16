import { requireRole } from "@/lib/platform/session";
import { rememberSender, relayToken } from "@/lib/platform/attendanceSms";
import { relayInstaller } from "@/lib/platform/smsRelaySource";
import { mobileOf } from "@/lib/platform/sms";

// 학원 맥 중계 설치 파일 내려받기(원장만). 솔라피 키·비밀 키·발신번호를 받아
// 설정을 채운 parah-sms-setup.sh 한 파일로 돌려준다. 솔라피 비밀 키는 앱 어디에도 남기지 않는다.
const KEY = /^[A-Za-z0-9]{8,64}$/;

export async function POST(request: Request) {
  const me = await requireRole("director");
  const f = await request.formData();
  const g = (k: string) => String(f.get(k) ?? "").trim();
  const back = (why: string) => Response.redirect(new URL(`/d/attendance?sms=setupfail&why=${encodeURIComponent(why)}#sms`, request.url), 303);

  const solapiKey = g("solapi_key");
  const solapiSecret = g("solapi_secret");
  const sender = mobileOf(g("solapi_from"));
  if (!KEY.test(solapiKey)) return back("API Key 가 맞지 않습니다");
  if (!KEY.test(solapiSecret)) return back("API Secret 이 맞지 않습니다");
  if (!sender) return back("발신번호가 휴대폰 번호가 아닙니다");

  const token = await relayToken();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!token) return back("11_출결_문자.sql 을 먼저 실행합니다");
  if (!supabaseUrl || !supabaseKey) return back("Supabase 주소가 없습니다");

  await rememberSender(sender, me.id);
  const body = relayInstaller({ supabaseUrl, supabaseKey, relayToken: token, solapiKey, solapiSecret, sender });
  return new Response(body, {
    headers: {
      "content-type": "application/x-sh; charset=utf-8",
      "content-disposition": 'attachment; filename="parah-sms-setup.sh"',
      "cache-control": "no-store",
    },
  });
}
