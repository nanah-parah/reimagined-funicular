import { describe, expect, it } from "vitest";
import { birthdayCheerDay, birthdayIn, enterMoment, examCountdown, examFor, isBirthdayCheer, monthMarks, pickCat, sameSchool, type ExamPeriod } from "./cheer";

const MWF = "월수금 19:00";
const TTS = "화·목·토 16:30";

describe("생일", () => {
  it("YYMMDD 를 그 해 날짜로", () => {
    expect(birthdayIn("091213", 2026)).toBe("2026-12-13");
    expect(birthdayIn("080229", 2026)).toBe("2026-02-28");
    expect(birthdayIn("080229", 2028)).toBe("2028-02-29");
    expect(birthdayIn("", 2026)).toBeNull();
  });
  it("수업 날이면 그날", () => expect(birthdayCheerDay("2026-12-11", MWF)).toBe("2026-12-11")); // 금
  it("수업 없는 날이면 바로 앞 수업 날", () => {
    expect(birthdayCheerDay("2026-12-13", MWF)).toBe("2026-12-11"); // 일 → 금
    expect(birthdayCheerDay("2026-12-13", TTS)).toBe("2026-12-12"); // 일 → 토
    expect(birthdayCheerDay("2026-12-14", TTS)).toBe("2026-12-12"); // 월 → 토
  });
  it("반 요일을 모르면 생일 그날", () => expect(birthdayCheerDay("2026-12-13", "")).toBe("2026-12-13"));
  it("1월 1일 생일을 지난해 12월에 미리", () => {
    // 2027-01-01 은 금 → 월수금이면 그날. 화목토면 2026-12-31(목)
    expect(isBirthdayCheer("2026-12-31", "100101", TTS)).toEqual({ yes: true, birthday: "2027-01-01" });
  });
});

const EX: ExamPeriod[] = [
  { school: "솔내고", grades: ["고2"], term: "2학기 기말", starts: "2026-12-15", ends: "2026-12-18", lead_days: 7 },
  { school: "가람여고", grades: [], term: "2학기 기말", starts: "2026-12-09", ends: "2026-12-11", lead_days: 7 },
];

describe("시험기간", () => {
  it("학교 이름은 꼬리를 떼고 본다", () => {
    expect(sameSchool("솔내고", "솔내 고등학교")).toBe(true);
    expect(sameSchool("솔내고", "솔내여고")).toBe(false);
    expect(sameSchool("솔내고등학교", "솔내고")).toBe(true);
    expect(sameSchool("", "")).toBe(false);
  });
  it("응원 시작일부터 끝날 때까지", () => {
    expect(examFor("2026-12-07", "솔내고", "고2", EX)).toBeNull();
    expect(examFor("2026-12-08", "솔내고", "고2", EX)?.term).toBe("2학기 기말");
    expect(examFor("2026-12-18", "솔내고", "고2", EX)).not.toBeNull();
    expect(examFor("2026-12-19", "솔내고", "고2", EX)).toBeNull();
  });
  it("학년이 다르면 아니다. 학년을 비우면 모두", () => {
    expect(examFor("2026-12-11", "솔내고", "고1", EX)).toBeNull();
    expect(examFor("2026-12-11", "가람여고", "고1", EX)).not.toBeNull();
  });
  it("남은 날", () => {
    expect(examCountdown("2026-12-11", EX[0])).toBe("D-4");
    expect(examCountdown("2026-12-16", EX[0])).toBe("시험 중");
  });
});

describe("들어올 때 하나만", () => {
  const base = { today: "2026-12-11", birth: "", schedule: MWF, school: "솔내고", grade: "고2", exams: EX, cameIn: true };
  it("생일 › 시험기간 › 일요일 › 등원", () => {
    expect(enterMoment({ ...base, birth: "091213" })).toEqual({ moment: "bday", note: "생일 12.13 · 미리 축하" });
    expect(enterMoment(base)).toEqual({ moment: "exam", note: "2학기 기말 D-4" });
    expect(enterMoment({ ...base, school: "" })).toEqual({ moment: "come", note: "" });
    expect(enterMoment({ ...base, school: "", today: "2026-12-13", cameIn: false })).toEqual({ moment: "sun", note: "" });
    expect(enterMoment({ ...base, school: "", cameIn: false })).toBeNull();
  });
  it("생일 당일", () => expect(enterMoment({ ...base, birth: "091211" })?.note).toBe("생일"));
});

describe("고양이 고르기", () => {
  it("바로 전 고양이는 건너뛴다", () => {
    for (let r = 0; r < 1; r += 0.05) expect(pickCat("aki", r)).not.toBe("aki");
  });
});

describe("달 띠", () => {
  it("시험 날과 응원 시작", () => {
    const m = monthMarks("2026-12", { starts: "2026-12-15", ends: "2026-12-18", lead_days: 3 });
    expect(m.length).toBe(31);
    expect(m.slice(10, 19).join(",")).toBe(",l,l,l,x,x,x,x,");
  });
});
