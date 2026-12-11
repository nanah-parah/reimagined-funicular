import { describe, expect, it } from "vitest";
import { afterFailure, isBirth6, nextLoginId, normalizeLoginId, sameName, statusLabel } from "./accounts";

describe("nextLoginId", () => {
  it("학생 첫 번호는 01", () => {
    expect(nextLoginId("student", [], 2026)).toBe("parah-2601");
  });
  it("가장 큰 번호 다음", () => {
    expect(nextLoginId("student", ["parah-2601", "parah-2617", "parah-2503", "parah-t04"], 2026)).toBe(
      "parah-2618"
    );
  });
  it("강사는 t 번호, 학생 번호와 섞이지 않는다", () => {
    expect(nextLoginId("teacher", ["parah-2601", "parah-t01"], 2026)).toBe("parah-t02");
  });
  it("99 다음은 100", () => {
    expect(nextLoginId("student", ["parah-2699"], 2026)).toBe("parah-26100");
  });
  it("원장 아이디는 번호로 세지 않는다", () => {
    expect(nextLoginId("teacher", ["parah-director"], 2026)).toBe("parah-t01");
  });
});

describe("isBirth6", () => {
  it.each([
    ["100315", true],
    ["080229", true],
    ["101301", false],
    ["100431", false],
    ["10031", false],
    ["1003a5", false],
  ])("%s → %s", (v, ok) => expect(isBirth6(v)).toBe(ok));
});

describe("normalizeLoginId", () => {
  it("번호만 쳐도 된다", () => {
    expect(normalizeLoginId(" 2601 ")).toBe("parah-2601");
    expect(normalizeLoginId("t01")).toBe("parah-t01");
  });
  it("대문자·이메일", () => {
    expect(normalizeLoginId("PARAH-2601")).toBe("parah-2601");
    expect(normalizeLoginId("Me@Mail.com")).toBe("me@mail.com");
  });
});

describe("afterFailure", () => {
  it("다섯 번째에 잠긴다", () => {
    expect(afterFailure(3)).toEqual({ failed: 4, lock: false });
    expect(afterFailure(4)).toEqual({ failed: 5, lock: true });
  });
});

import { josa } from "./accounts";
describe("josa", () => {
  it("받침", () => {
    expect(josa("김가원", ["을", "를"])).toBe("김가원을");
    expect(josa("학생 A", ["을", "를"])).toBe("학생 A를");
    expect(josa("이서", ["을", "를"])).toBe("이서를");
    expect(josa("학생", ["으로", "로"])).toBe("학생으로");
    expect(josa("강사", ["으로", "로"])).toBe("강사로");
    expect(josa("휴원 · 기록 보존", ["으로", "로"])).toBe("휴원 · 기록 보존으로");
    expect(josa("퇴원", ["으로", "로"])).toBe("퇴원으로");
  });
});

describe("퇴원·지우기", () => {
  it("이름 확인은 빈칸을 무시하고 그대로여야", () => {
    expect(sameName("노한나", "노한나")).toBe(true);
    expect(sameName(" 노 한나 ", "노한나")).toBe(true);
    expect(sameName("노한", "노한나")).toBe(false);
    expect(sameName("", "")).toBe(false);
  });
  it("강사는 퇴사", () => {
    expect(statusLabel("left", "student")).toBe("퇴원");
    expect(statusLabel("left", "teacher")).toBe("퇴사");
    expect(statusLabel("paused", "teacher")).toBe("휴원 · 기록 보존");
  });
});
