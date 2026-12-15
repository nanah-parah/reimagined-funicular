import { describe, expect, it } from "vitest";
import { VERSES, verseFor, verseLine } from "./verses";

describe("맨 뒷면 말씀", () => {
  it("72구절, 줄표 없음", () => {
    expect(VERSES.length).toBe(72);
    for (const [ref, text] of VERSES) expect(`${ref} ${text}`).not.toMatch(/[—–]/);
  });
  it("같은 학습지는 늘 같은 구절, 번호는 1부터 72", () => {
    expect(verseFor("abc")).toBe(verseFor("abc"));
    const seen = new Set(Array.from({ length: 500 }, (_, i) => verseFor(`ws-${i}`)));
    for (const n of seen) expect(n >= 1 && n <= 72).toBe(true);
    expect(seen.size).toBeGreaterThan(40);
  });
  it("구절과 출처를 한 줄로", () => {
    expect(verseLine(1)).toBe("Your word is a lamp to my feet, and a light for my path.  ·  Psalm 119:105");
    expect(verseLine(null)).toBe("");
  });
});
