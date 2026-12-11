import { describe, expect, it } from "vitest";
import { atKst, kstTime, lateBy, meetsOn, monthCount, monthDays, parseSchedule, shiftMonth, stateOf, toCsv, dayLabel } from "./attendance";

describe("attendance", () => {
  it("수업 시간 글 읽기", () => {
    expect(parseSchedule("화·목 16:30")).toEqual({ days: [2, 4], time: "16:30" });
    expect(parseSchedule("월수금 19:00-21:00")).toEqual({ days: [1, 3, 5], time: "19:00" });
    expect(parseSchedule("토요일 10시")).toEqual({ days: [6], time: "10:00" });
    expect(parseSchedule("")).toEqual({ days: [], time: null });
  });
  it("요일과 날짜", () => {
    expect(meetsOn("화·목 16:30", "2026-12-10")).toBe(true); // 목
    expect(meetsOn("화·목 16:30", "2026-12-11")).toBe(false); // 금
    expect(dayLabel("2026-12-11")).toBe("12.11 금");
  });
  it("한국 시각", () => {
    const iso = atKst("2026-12-11", "16:42");
    expect(kstTime(iso)).toBe("16:42");
    expect(lateBy(iso, "2026-12-11", "16:30")).toBe(12);
    expect(lateBy(atKst("2026-12-11", "16:20"), "2026-12-11", "16:30")).toBe(null);
  });
  it("상태", () => {
    expect(stateOf(undefined)).toBe("none");
    expect(stateOf({ in_at: "x", out_at: null, absent: false, memo: "" })).toBe("in");
    expect(stateOf({ in_at: "x", out_at: "y", absent: false, memo: "" })).toBe("out");
    expect(stateOf({ in_at: null, out_at: null, absent: true, memo: "" })).toBe("absent");
  });
  it("달", () => {
    expect(monthDays("2026-02")).toHaveLength(28);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    const m = monthCount(
      [
        { day: "2026-12-08", in_at: atKst("2026-12-08", "16:40"), out_at: null, absent: false, memo: "" },
        { day: "2026-12-10", in_at: atKst("2026-12-10", "16:20"), out_at: atKst("2026-12-10", "19:00"), absent: false, memo: "" },
        { day: "2026-12-11", in_at: null, out_at: null, absent: true, memo: "" },
      ],
      "화·목 16:30"
    );
    expect(m).toEqual({ came: 2, absent: 1, late: 1 });
  });
  it("CSV", () => {
    expect(toCsv([["a", "b,c"]])).toBe('﻿a,"b,c"');
  });
});

describe("lateOn", () => {
  it("수업 없는 날은 늦음을 보지 않는다", async () => {
    const { lateOn, atKst } = await import("./attendance");
    expect(lateOn(atKst("2026-12-11", "19:37"), "2026-12-11", "화·목 16:30")).toBe(null);
    expect(lateOn(atKst("2026-12-10", "16:45"), "2026-12-10", "화·목 16:30")).toBe(15);
  });
});
