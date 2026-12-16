import { describe, expect, it } from "vitest";
import { dotDay, enrolledDay } from "./enrolled";

describe("학원 등록일", () => {
  it("적어 둔 등록일이 먼저", () => {
    expect(enrolledDay("2025-03-02", "2026-12-16T01:00:00Z")).toBe("2025-03-02");
  });
  it("없으면 계정을 만든 날(KST)", () => {
    expect(enrolledDay(null, "2026-12-15T16:30:00Z")).toBe("2026-12-16");
  });
  it("점으로", () => {
    expect(dotDay("2025-03-02")).toBe("2025.03.02");
    expect(dotDay("")).toBe("");
  });
});
