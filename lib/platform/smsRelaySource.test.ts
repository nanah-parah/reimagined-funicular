import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RELAY_MJS, relayInstaller } from "./smsRelaySource";

const cfg = {
  supabaseUrl: "https://example.supabase.co",
  supabaseKey: "sb_publishable_x",
  relayToken: "t0k",
  solapiKey: "NCSKEY",
  solapiSecret: "SECRET",
  sender: "01039760300",
};

describe("학원 맥 중계", () => {
  it("중계 글은 자바스크립트로 읽힌다", () => {
    const dir = mkdtempSync(join(tmpdir(), "relay-"));
    writeFileSync(join(dir, "relay.mjs"), RELAY_MJS);
    const r = spawnSync(process.execPath, ["--check", join(dir, "relay.mjs")], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  });

  it("설치 글은 bash 로 읽히고 설정·잠자기 막기를 담는다", () => {
    const sh = relayInstaller(cfg);
    const dir = mkdtempSync(join(tmpdir(), "relay-"));
    writeFileSync(join(dir, "setup.sh"), sh);
    const r = spawnSync("bash", ["-n", join(dir, "setup.sh")], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(sh).toContain('"relayToken": "t0k"');
    expect(sh).toContain("/usr/bin/caffeinate");
    expect(sh).toContain("<string>-i</string>");
    expect(sh).toContain("chmod 600");
  });
});
