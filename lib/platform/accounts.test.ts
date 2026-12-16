import { describe, expect, it } from "vitest";
import { afterFailure, isBirth6, nextLoginId, normalizeLoginId, oldLoginId, sameName, statusLabel } from "./accounts";

describe("nextLoginId", () => {
  it("학생은 parah301, 선생님은 parah101 부터", () => {
    expect(nextLoginId("student", [])).toBe("parah301");
    expect(nextLoginId("teacher", [])).toBe("parah101");
  });
  it("그 번호대의 가장 큰 번호 다음", () => {
    expect(nextLoginId("student", ["parah301", "parah317", "parah104", "parah-2603"])).toBe("parah318");
    expect(nextLoginId("teacher", ["parah301", "parah101", "parah-t07"])).toBe("parah102");
  });
  it("999 다음은 1000", () => {
    expect(nextLoginId("student", ["parah999"])).toBe("parah1000");
  });
  it("원장 아이디는 번호로 세지 않는다", () => {
    expect(nextLoginId("teacher", ["parah-director", "parah"])).toBe("parah101");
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
    expect(normalizeLoginId(" 301 ")).toBe("parah301");
    expect(normalizeLoginId("101")).toBe("parah101");
    expect(normalizeLoginId("parah-301")).toBe("parah301");
  });
  it("예전 꼴은 그대로", () => {
    expect(normalizeLoginId("parah-2601")).toBe("parah-2601");
    expect(normalizeLoginId("parah-t01")).toBe("parah-t01");
    expect(normalizeLoginId("t01")).toBe("parah-t01");
    expect(oldLoginId(normalizeLoginId("2601"))).toBe("parah-2601");
    expect(oldLoginId("parah301")).toBeNull();
  });
  it("대문자·이메일", () => {
    expect(normalizeLoginId("PARAH301")).toBe("parah301");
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
