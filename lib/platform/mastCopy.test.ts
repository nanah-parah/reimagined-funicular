import { describe, expect, it } from "vitest";
import { CHAPTER_COPY, LEADS, UNIT_COPY, WIDE_COPY, characterOf, fillLead, leadTemplate, unitCopy } from "./mastCopy";
import { isAutoMast, mastDefaults } from "./worksheet";

const ALL = [...Object.values(UNIT_COPY), ...Object.values(CHAPTER_COPY), WIDE_COPY];

describe("mastCopy", () => {
  it("공통수학1 소단원 17개 모두 문안이 있다", () => {
    expect(Object.keys(UNIT_COPY)).toHaveLength(17);
  });
  it("줄표가 없고 스탠자는 낱말마다 3~4행", () => {
    for (const x of ALL) {
      for (const v of [x.word_a, x.word_b, x.stanza, x.spine]) expect(v).not.toMatch(/[—–]/);
      const [a, b] = x.stanza.split("||");
      for (const half of [a, b]) expect(half.split("|").length).toBeGreaterThanOrEqual(3);
      expect(a.split("|").length).toBeLessThanOrEqual(4);
    }
    for (const t of Object.values(LEADS)) expect(t).not.toMatch(/[—–]/);
  });
  it("소단원 하나면 그 소단원, 여럿이면 대단원 짝, 넘나들면 넓은 짝", () => {
    expect(unitCopy(["P1-03-A", "P1-03-C"]).word_a).toBe("Divide");
    expect(unitCopy(["P1-01-A", "P1-04-B"]).word_b).toBe("Factor");
    expect(unitCopy(["P1-01-A", "P2-05-B"])).toBe(WIDE_COPY);
    expect(unitCopy([])).toBe(WIDE_COPY);
  });
  it("성격", () => {
    expect(characterOf({ wrong: true, origin: "market", codes: [] })).toBe("wrong");
    expect(characterOf({ origin: "market", codes: [] })).toBe("market");
    expect(characterOf({ origin: "unit", order: "mix", codes: ["P1-03-A"] })).toBe("mix");
    expect(characterOf({ origin: "unit", order: "type", codes: ["P1-03-A", "P1-04-A"] })).toBe("span");
    expect(characterOf({ origin: "unit", order: "type", codes: ["P1-03-A"] })).toBe("order");
  });
  it("가운데 두 줄은 틀로 알아보고 문항 수만 다시 쓴다", () => {
    const v = fillLead(LEADS.wrong, 6);
    expect(v).toBe("six that slipped|now asked again.");
    expect(fillLead(leadTemplate(v)!, 4)).toBe("four that slipped|now asked again.");
    expect(leadTemplate("six questions,|one evening.")).not.toBeNull();
    expect(leadTemplate("before the test.")).toBeNull();
  });
  it("기본형 v5 문안은 자동으로 알아본다(원장이 고친 것은 아님)", () => {
    const d = mastDefaults("basic", 6, "exam", { codes: ["P2-07-A"], character: "mix" });
    expect(d.word_a).toBe("Judge");
    expect(d.lead).toBe("six, out of order|the tool is not named.");
    for (const f of ["word_a", "word_b", "stanza", "spine", "lead"] as const) expect(isAutoMast("basic", f, d[f])).toBe(true);
    expect(isAutoMast("basic", "word_a", "Breathe")).toBe(false);
  });
});
