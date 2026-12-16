import { describe, expect, it } from "vitest";
import { atKst } from "./attendance";
import { attendanceText, maskPhone, mobileOf, prettyPhone, smsBytes } from "./sms";

describe("sms", () => {
  it("출결 문안은 사실 한 줄", () => {
    expect(attendanceText("김가원", "in", atKst("2026-12-16", "18:02"))).toBe("[parah maths] 김가원 학생이 18:02에 등원했습니다.");
    expect(attendanceText(" 김가원 ", "out", atKst("2026-12-16", "21:40"))).toBe("[parah maths] 김가원 학생이 21:40에 하원했습니다.");
  });
  it("단문 한도 안", () => {
    expect(smsBytes("[parah maths] 김가원 학생이 18:02에 등원했습니다.")).toBeLessThanOrEqual(90);
    expect(smsBytes("[parah maths] 남궁가나다라 학생이 18:02에 등원했습니다.")).toBeLessThanOrEqual(90);
    expect(smsBytes("ab가")).toBe(4);
  });
  it("휴대폰 번호 읽기", () => {
    expect(mobileOf("010-3975-4975")).toBe("01039754975");
    expect(mobileOf("010 3975 4975")).toBe("01039754975");
    expect(mobileOf("+82 10-3975-4975")).toBe("01039754975");
    expect(mobileOf("011-234-5678")).toBe("0112345678");
    expect(mobileOf("02-123-4567")).toBe(null);
    expect(mobileOf("")).toBe(null);
  });
  it("번호 보이기", () => {
    expect(maskPhone("01039754975")).toBe("010-****-4975");
    expect(prettyPhone("01039754975")).toBe("010-3975-4975");
  });
});
