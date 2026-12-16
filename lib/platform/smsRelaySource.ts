// 학원 맥에서 도는 문자 중계 프로그램(Node 18 이상, 덧붙일 꾸러미 없음)과 그 설치 글.
// 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 등록한 고정 공인 IP(학원 인터넷)에서만 받는다.
// 그래서 앱은 문자를 '대기'로 쌓고, 이 프로그램이 몇 초마다 가져가 솔라피로 보내고 결과를 적는다.
// 원장 출결 화면의 '설치 파일 내려받기'가 설정을 채워 한 파일(parah-sms-setup.sh)로 내려준다.
// 이 글 안에는 백틱과 달러-중괄호를 쓰지 않는다(템플릿 문자열 안이라서).

export const RELAY_MJS = String.raw`// parah maths · 출결 문자 중계 (학원 맥)
// 몇 초마다 앱에 쌓인 출결 문자를 가져가 솔라피로 보내고 결과를 적는다. 화면은 꺼져도 된다.
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const C = JSON.parse(readFileSync(new URL("./config.json", import.meta.url), "utf8"));
const SOLAPI = (C.solapiBase || "https://api.solapi.com").replace(/\/+$/, "");
const EVERY = Number(C.everyMs || 4000);
const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpc(fn, args) {
  const r = await fetch(C.supabaseUrl.replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: C.supabaseKey, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(fn + " " + r.status + " " + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}

const ALPHA = "1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
function auth() {
  const date = new Date().toISOString();
  const salt = Array.from(randomBytes(32), (x) => ALPHA[x % ALPHA.length]).join("");
  const sig = createHmac("sha256", C.solapiSecret).update(date + salt).digest("hex");
  return "HMAC-SHA256 apiKey=" + C.solapiKey + ", date=" + date + ", salt=" + salt + ", signature=" + sig;
}

// 한 번에 여러 통. 통마다 { id, ok, messageId, error }
async function send(rows) {
  const messages = rows.map((r) => ({ to: r.to_phone, from: C.sender, text: r.body, customFields: { ref: String(r.id) } }));
  let res, body;
  try {
    res = await fetch(SOLAPI + "/messages/v4/send-many/fast", {
      method: "POST",
      headers: { Authorization: auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ messages, allowDuplicates: true, showMessageList: true }),
      signal: AbortSignal.timeout(10000),
    });
    body = await res.json().catch(() => ({}));
  } catch (e) {
    return rows.map((r) => ({ id: r.id, ok: false, messageId: "", error: "솔라피에 닿지 못함" }));
  }
  if (!res.ok) {
    const why = body.errorMessage || body.errorCode || "솔라피 오류 " + res.status;
    return rows.map((r) => ({ id: r.id, ok: false, messageId: "", error: why }));
  }
  const failed = new Map();
  for (const f of body.failedMessageList || []) {
    if (f.customFields && f.customFields.ref) failed.set(f.customFields.ref, f);
    if (f.to) failed.set("to:" + f.to, f);
  }
  const listed = new Map((body.messageList || []).map((m) => [(m.customFields && m.customFields.ref) || "", m]));
  return rows.map((r) => {
    const f = failed.get(String(r.id)) || failed.get("to:" + r.to_phone);
    if (f) return { id: r.id, ok: false, messageId: f.messageId || "", error: f.statusMessage || f.statusCode || "접수 안 됨" };
    return { id: r.id, ok: true, messageId: (listed.get(String(r.id)) || {}).messageId || "", error: "" };
  });
}

let ip = "", ipAt = 0;
async function myIp() {
  if (Date.now() - ipAt < 30 * 60 * 1000) return ip;
  try {
    const r = await fetch(C.ipCheck || "https://checkip.amazonaws.com", { signal: AbortSignal.timeout(5000) });
    ip = (await r.text()).trim().slice(0, 45);
    ipAt = Date.now();
  } catch {}
  return ip;
}

async function tick() {
  const rows = await rpc("sms_relay_claim", { p_token: C.relayToken, p_limit: 20, p_ip: await myIp() });
  if (!rows || !rows.length) return;
  const results = await send(rows);
  for (const x of results) {
    await rpc("sms_relay_done", { p_token: C.relayToken, p_id: x.id, p_ok: x.ok, p_message_id: x.messageId, p_error: x.error });
    log(x.ok ? "보냄" : "실패", x.id, x.error);
  }
}

log("parah 문자 중계 시작", C.supabaseUrl);
let wait = EVERY;
for (;;) {
  try {
    await tick();
    wait = EVERY;
  } catch (e) {
    log("오류", e && e.message ? e.message : e);
    wait = Math.min(wait * 2, 60000);
  }
  if (C.once) break;
  await sleep(wait);
}
`;

export type RelayConfig = {
  supabaseUrl: string;
  supabaseKey: string;
  relayToken: string;
  solapiKey: string;
  solapiSecret: string;
  sender: string;
};

// 맥 설치 글. 터미널에서 bash ~/Downloads/parah-sms-setup.sh 한 줄이면
// ~/parah-sms 에 프로그램과 설정을 두고, 로그인하면 저절로 켜지게(LaunchAgent) 하며,
// caffeinate -i 로 이 프로그램이 도는 동안 맥이 잠들지 않게 한다(화면은 꺼져도 된다).
export function relayInstaller(c: RelayConfig): string {
  const config = JSON.stringify(c, null, 2);
  return [
    "#!/bin/bash",
    "# parah maths · 출결 문자 중계 설치 (학원 맥)",
    "# 터미널에서:  bash ~/Downloads/parah-sms-setup.sh",
    "set -e",
    'DIR="$HOME/parah-sms"',
    'PLIST="$HOME/Library/LaunchAgents/kr.parah.sms.plist"',
    'NODE=""',
    'for n in /usr/local/bin/node /opt/homebrew/bin/node "$(command -v node 2>/dev/null)"; do',
    '  if [ -n "$n" ] && [ -x "$n" ]; then NODE="$n"; break; fi',
    "done",
    'if [ -z "$NODE" ]; then',
    '  echo "Node 가 없습니다. https://nodejs.org 에서 LTS 를 내려받아 설치한 뒤 이 줄을 다시 실행합니다."',
    "  open https://nodejs.org/ko/download 2>/dev/null || true",
    "  exit 1",
    "fi",
    'MAJOR=$("$NODE" -p "process.versions.node.split(\'.\')[0]")',
    'if [ "$MAJOR" -lt 18 ]; then echo "Node $MAJOR 은 오래되었습니다. nodejs.org 에서 LTS 로 새로 설치합니다."; exit 1; fi',
    'mkdir -p "$DIR" "$HOME/Library/LaunchAgents"',
    "cat > \"$DIR/relay.mjs\" <<'PARAH_RELAY'",
    RELAY_MJS.trimEnd(),
    "PARAH_RELAY",
    "cat > \"$DIR/config.json\" <<'PARAH_CONFIG'",
    config,
    "PARAH_CONFIG",
    'chmod 600 "$DIR/config.json"',
    'cat > "$PLIST" <<PARAH_PLIST',
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    "  <key>Label</key><string>kr.parah.sms</string>",
    "  <key>ProgramArguments</key><array>",
    "    <string>/usr/bin/caffeinate</string><string>-i</string>",
    "    <string>$NODE</string><string>$DIR/relay.mjs</string>",
    "  </array>",
    "  <key>WorkingDirectory</key><string>$DIR</string>",
    "  <key>RunAtLoad</key><true/>",
    "  <key>KeepAlive</key><true/>",
    "  <key>StandardOutPath</key><string>$DIR/relay.log</string>",
    "  <key>StandardErrorPath</key><string>$DIR/relay.log</string>",
    "</dict></plist>",
    "PARAH_PLIST",
    'launchctl bootout "gui/$(id -u)/kr.parah.sms" 2>/dev/null || true',
    'launchctl bootstrap "gui/$(id -u)" "$PLIST"',
    "sleep 3",
    'echo ""',
    'echo "설치가 끝났습니다. 이 맥이 켜져 있는 동안 출결 문자가 나갑니다."',
    'echo "최근 기록:"',
    'tail -n 3 "$DIR/relay.log" 2>/dev/null || true',
    "",
  ].join("\n");
}
