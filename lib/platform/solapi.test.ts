import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { authHeader, sendSolapi } = await import("./solapi");

const c = { key: "KEY", secret: "SECRET", sender: "01039760300", base: "https://3-35-1-2.sslip.io", relayToken: "RT" };

describe("solapi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("서명은 HMAC-SHA256(secret, date + salt)", () => {
    const h = authHeader(c, "2026-12-16T09:00:00.000Z", "abc");
    const sig = createHmac("sha256", "SECRET").update("2026-12-16T09:00:00.000Zabc").digest("hex");
    expect(h).toBe(`HMAC-SHA256 apiKey=KEY, date=2026-12-16T09:00:00.000Z, salt=abc, signature=${sig}`);
  });

  it("통마다 접수와 실패를 나눈다", async () => {
    const fetch = vi.fn(async (u: string, init: RequestInit) => {
      expect(u).toBe("https://3-35-1-2.sslip.io/messages/v4/send-many/fast");
      expect(new Headers(init.headers).get("X-Relay-Token")).toBe("RT");
      const body = JSON.parse(String(init.body));
      expect(body.messages).toHaveLength(2);
      expect(body.messages[0]).toMatchObject({ to: "01011112222", from: "01039760300" });
      return new Response(
        JSON.stringify({
          failedMessageList: [{ to: "01033334444", statusMessage: "잔액 부족", statusCode: "3059", customFields: { ref: "2" } }],
          messageList: [{ messageId: "M1", statusCode: "2000", statusMessage: "정상 접수", customFields: { ref: "1" } }],
          groupInfo: {},
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetch);
    const r = await sendSolapi(c, [
      { ref: "1", to: "010-1111-2222", text: "[parah maths] 김가원 18:02 등원" },
      { ref: "2", to: "010 3333 4444", text: "[parah maths] 김나원 18:02 등원" },
      { ref: "3", to: "02-123-4567", text: "x" },
    ]);
    expect(r.find((x) => x.ref === "1")).toMatchObject({ ok: true, messageId: "M1" });
    expect(r.find((x) => x.ref === "2")).toMatchObject({ ok: false, error: "잔액 부족" });
    expect(r.find((x) => x.ref === "3")).toMatchObject({ ok: false, error: "휴대폰 번호가 아님" });
  });

  it("솔라피가 거절하면 모두 실패로", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ errorCode: "InvalidApiKey", errorMessage: "API Key 가 올바르지 않습니다" }), { status: 403 })));
    const r = await sendSolapi(c, [{ ref: "1", to: "01011112222", text: "t" }]);
    expect(r).toEqual([{ ref: "1", ok: false, messageId: "", error: "API Key 가 올바르지 않습니다" }]);
  });

  it("중계가 막으면 토큰을 보라고 한다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("parah relay ok", { status: 403 })));
    const r = await sendSolapi(c, [{ ref: "1", to: "01011112222", text: "t" }]);
    expect(r[0].error).toBe("중계가 거절함(SOLAPI_RELAY_TOKEN 확인)");
  });
});
