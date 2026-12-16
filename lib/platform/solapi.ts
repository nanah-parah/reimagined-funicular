import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { mobileOf } from "./sms";

// 솔라피(SOLAPI) 문자 보내기 — 서버 전용. 공식 SDK(solapi 6.1)와 같은 방식으로 직접 부른다.
// 인증: HMAC-SHA256 apiKey=…, date=…, salt=…, signature=hex(HMAC(secret, date + salt))
// 보내기: POST https://api.solapi.com/messages/v4/send-many/fast  { messages: [{ to, from, text }] }
//
// 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 키에 직접 적은 고정 공인 IP 에서만 받는다.
// Vercel 은 고정 IP 가 없어서, 고정 IP 를 가진 중계(AWS Lightsail 서울, ops/sms-relay)를 거친다.
// 중계는 서명된 요청을 그대로 솔라피로 넘길 뿐이고 솔라피 키는 갖지 않는다.
//
// Vercel 환경 변수 다섯 개가 모두 있어야 켜진다(NEXT_PUBLIC_ 을 붙이지 않는다).
//   SOLAPI_API_KEY      솔라피 API Key(허용 IP = 중계 서버 고정 IP)
//   SOLAPI_API_SECRET   같은 키의 시크릿
//   SOLAPI_SENDER       솔라피에 등록한 발신번호(01039760300)
//   SOLAPI_RELAY_URL    중계 주소 https://<고정IP 점을 줄표로>.sslip.io
//   SOLAPI_RELAY_TOKEN  중계 시작 스크립트에 넣은 값
// 하나라도 비면 아무것도 보내지 않는다.

export type SolapiConfig = { key: string; secret: string; sender: string; base: string; relayToken: string };

export function solapiConfig(): SolapiConfig | null {
  const key = process.env.SOLAPI_API_KEY?.trim();
  const secret = process.env.SOLAPI_API_SECRET?.trim();
  const sender = (process.env.SOLAPI_SENDER ?? "").replace(/\D/g, "");
  const relay = (process.env.SOLAPI_RELAY_URL ?? "").trim().replace(/\/+$/, "");
  const relayToken = process.env.SOLAPI_RELAY_TOKEN?.trim() ?? "";
  if (!key || !secret || !sender || !/^https:\/\/[^/]+$/.test(relay) || !relayToken) return null;
  return { key, secret, sender, base: relay, relayToken };
}

const ALPHA = "1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
function salt(n = 32) {
  const b = randomBytes(n);
  return Array.from(b, (x) => ALPHA[x % ALPHA.length]).join("");
}

export function authHeader(c: { key: string; secret: string }, date = new Date().toISOString(), s = salt()) {
  const signature = createHmac("sha256", c.secret).update(date + s).digest("hex");
  return `HMAC-SHA256 apiKey=${c.key}, date=${date}, salt=${s}, signature=${signature}`;
}

export type Outgoing = { ref: string; to: string; text: string };
// 한 통마다: 접수됐으면 messageId, 아니면 이유
export type Result = { ref: string; ok: boolean; messageId: string; error: string };

// 여러 통을 한 번에. 솔라피가 받아 준 것(접수)과 거절한 것을 통마다 돌려준다.
// 접수는 '통신사로 넘겼다'는 뜻이고, 실제 도착 여부는 솔라피 화면의 발송 내역에서 본다.
export async function sendSolapi(c: SolapiConfig, list: Outgoing[]): Promise<Result[]> {
  const ok = list.filter((m) => mobileOf(m.to));
  const bad: Result[] = list.filter((m) => !mobileOf(m.to)).map((m) => ({ ref: m.ref, ok: false, messageId: "", error: "휴대폰 번호가 아님" }));
  if (!ok.length) return bad;
  const messages = ok.map((m) => ({ to: mobileOf(m.to)!, from: c.sender, text: m.text, customFields: { ref: m.ref } }));
  let res: Response;
  try {
    res = await fetch(`${c.base}/messages/v4/send-many/fast`, {
      method: "POST",
      headers: { Authorization: authHeader(c), "Content-Type": "application/json", "X-Relay-Token": c.relayToken },
      body: JSON.stringify({ messages, allowDuplicates: true, showMessageList: true }), // 형제가 같은 번호여도 각각
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    const why = e instanceof Error && e.name === "TimeoutError" ? "중계·솔라피 응답 없음" : "중계 서버에 닿지 못함";
    return [...bad, ...ok.map((m) => ({ ref: m.ref, ok: false, messageId: "", error: why }))];
  }
  const body = (await res.json().catch(() => ({}))) as {
    errorCode?: string;
    errorMessage?: string;
    failedMessageList?: { messageId?: string; statusMessage?: string; statusCode?: string; customFields?: Record<string, string>; to?: string }[];
    messageList?: { messageId?: string; statusCode?: string; statusMessage?: string; customFields?: Record<string, string> }[];
  };
  if (!res.ok) {
    // 중계가 막으면(토큰·경로) 솔라피 오류 글 없이 403 이 온다
    const why = body.errorMessage || body.errorCode || (res.status === 403 ? "중계가 거절함(SOLAPI_RELAY_TOKEN 확인)" : `솔라피 오류 ${res.status}`);
    return [...bad, ...ok.map((m) => ({ ref: m.ref, ok: false, messageId: "", error: why }))];
  }
  // 통마다 붙인 ref 로 짝을 맞춘다. ref 가 돌아오지 않으면 받는 번호로
  const failed = new Map((body.failedMessageList ?? []).flatMap((f) => [[f.customFields?.ref ?? "", f], [`to:${f.to ?? ""}`, f]] as const));
  const listed = new Map((body.messageList ?? []).map((f) => [f.customFields?.ref ?? "", f]));
  return [
    ...bad,
    ...ok.map((m) => {
      const f = failed.get(m.ref) ?? failed.get(`to:${mobileOf(m.to)}`);
      if (f) return { ref: m.ref, ok: false, messageId: f.messageId ?? "", error: f.statusMessage || f.statusCode || "접수 안 됨" };
      return { ref: m.ref, ok: true, messageId: listed.get(m.ref)?.messageId ?? "", error: "" };
    }),
  ];
}
