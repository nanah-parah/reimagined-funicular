import { describe, expect, it } from "vitest";
import { spineName, spineTone } from "./bookSpine";

describe("spineName", () => {
  it("영문 이름은 그대로 대문자", () => {
    expect(spineName("RADIX")).toBe("RADIX");
    expect(spineName("ELICIT 공통수학1")).toBe("ELICIT");
  });
  it("알려진 시중교재는 영문 책등", () => {
    expect(spineName("올림포스 유형편")).toBe("OLYMPOS");
    expect(spineName("마플시너지")).toBe("MAPL SYNERGY");
  });
  it("모르는 한글 책은 이름 그대로", () => {
    expect(spineName("쎈")).toBe("쎈");
  });
});

describe("spineTone", () => {
  it("시리즈마다 고정된 명도, 모르는 책은 가장 짙게", () => {
    expect(spineTone("올림포스 유형편")).toBe(0);
    expect(spineTone("RADIX")).toBe(1);
    expect(spineTone("OPUS")).toBe(4);
    expect(spineTone("쎈")).toBe(6);
  });
});
