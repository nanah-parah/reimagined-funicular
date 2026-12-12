import { describe, expect, it } from "vitest";
import { diagnose, hypotheses, levelOf, stairLens, stairRows, termOf, termSpan, type Evidence } from "./cause";

describe("diagnose: 사전 대조", () => {
  const traps = [
    { value: "-11", cause: "sub" },
    { value: "22", cause: "div" },
  ];
  it("사전의 값과 같으면 그 원인", () => {
    expect(diagnose("수", "4", "-11", traps)).toBe("sub");
    expect(diagnose("수", "4", "22", traps)).toBe("div");
  });
  it("값이 같은 꼴이면(분수·소수) 같은 원인", () => {
    expect(diagnose("분수", "4/3", "1.5", [{ value: "3/2", cause: "inv" }])).toBe("inv");
  });
  it("두 원인이 같은 값을 내면 둘 다", () => {
    expect(diagnose("수", "4", "7", [{ value: "7", cause: "a" }, { value: "7", cause: "b" }])).toBe("a|b");
  });
  it("정답과 같은 함정 값은 쓰지 않는다", () => {
    expect(diagnose("수", "4", "4", [{ value: "4", cause: "a" }])).toBe("");
  });
  it("사전에 없고 꼴도 아니면 미상", () => {
    expect(diagnose("수", "4", "9", traps)).toBe("");
  });
  it("객관식은 사전에 있을 때만", () => {
    expect(diagnose("객관식", "③", "②", [{ value: "②", cause: "pm" }])).toBe("pm");
    expect(diagnose("객관식", "③", "④", [{ value: "②", cause: "pm" }])).toBe("");
  });
});

describe("diagnose: 겉모양 관찰", () => {
  it("부호만 반대", () => {
    expect(diagnose("수", "-5", "5", [])).toBe("g:sign");
    expect(diagnose("수", "0", "0.0001", [])).toBe("");
    expect(diagnose("근호", "-2√2", "2√2", [])).toBe("g:sign");
  });
  it("여러 답의 일부만, 또는 다른 값이 섞임", () => {
    expect(diagnose("여러 답", "2, -2", "2", [])).toBe("g:part");
    expect(diagnose("여러 답", "2, -2", "2, -2, 4", [])).toBe("g:more");
  });
  it("범위 끝값만 다름", () => {
    expect(diagnose("범위", "-1<x<3", "-1≤x≤3", [])).toBe("g:edge");
  });
});

describe("가설의 확신", () => {
  it("근거 하나는 후보, 다른 문항에서 되풀이되면 되풀이, 피해 맞히면 옅어짐", () => {
    expect(levelOf(1, 0)).toBe("candidate");
    expect(levelOf(2, 0)).toBe("repeat");
    expect(levelOf(3, 1)).toBe("repeat");
    expect(levelOf(2, 1)).toBe("candidate");
    expect(levelOf(2, 2)).toBe("fading");
  });
  const ev = (id: number, item: string, at: string, cause = "pm"): Evidence => ({ attempt_id: id, item_id: item, code: "P1-01-B", cause, at, submitted: "2", where: "" });
  it("같은 문항을 거듭 틀린 것은 근거 하나", () => {
    const h = hypotheses([ev(1, "a", "2026-12-01"), ev(2, "a", "2026-12-02")], [], []);
    expect(h[0].evidence).toHaveLength(1);
    expect(h[0].level).toBe("candidate");
  });
  it("다른 문항 둘이면 되풀이, 첫 근거 뒤 같은 함정을 피해 맞히면 반대 근거", () => {
    const h = hypotheses([ev(1, "a", "2026-12-01"), ev(2, "b", "2026-12-03")], [{ item_id: "c", code: "P1-01-B", at: "2026-12-04", causes: ["pm"] }, { item_id: "d", code: "P1-01-B", at: "2026-11-01", causes: ["pm"] }], []);
    expect(h[0].against).toHaveLength(1);
    expect(h[0].level).toBe("candidate");
  });
  it("선생님 관찰이 붙는다(같은 원인이 유형 전체보다 먼저)", () => {
    const h = hypotheses([ev(1, "a", "2026-12-01")], [], [
      { id: 1, layer: 1, step: null, code: "P1-01-B", cause: "", read: "concept", memo: "", at: "2026-12-05", by: "" },
      { id: 2, layer: 1, step: null, code: "P1-01-B", cause: "pm", read: "rush", memo: "", at: "2026-12-02", by: "" },
    ]);
    expect(h[0].note?.read).toBe("rush");
  });
});

describe("계단 층", () => {
  it("오른 단과 멈춘 단", () => {
    const rows = stairRows([
      { code: "A", step: 0, item_id: "1", verdict: "correct" },
      { code: "A", step: 1, item_id: "2", verdict: "wrong" },
      { code: "A", step: 1, item_id: "2", verdict: "wrong" },
      { code: "B", step: 0, item_id: "3", verdict: "wrong" },
      { code: "B", step: 0, item_id: "3", verdict: "correct" },
      { code: "B", step: 1, item_id: "4", verdict: "wrong" },
      { code: "B", step: 1, item_id: "4", verdict: "wrong" },
    ]);
    expect(rows).toEqual([
      { code: "A", top: 0, stop: 1, tries: 3 },
      { code: "B", top: 0, stop: 1, tries: 4 },
    ]);
    expect(stairLens(rows)).toEqual([{ step: 1, codes: ["A", "B"], level: "repeat" }]);
  });
});

describe("학기", () => {
  it("3~8월 1학기, 9~2월 2학기", () => {
    expect(termOf("2026-03-02")).toBe("2026-1");
    expect(termOf("2026-12-12")).toBe("2026-2");
    expect(termOf("2027-02-10")).toBe("2026-2");
    expect(termSpan("2026-2")).toEqual(["2026-09-01", "2027-02-28"]);
  });
});

import { weakFrom } from "./cause";
describe("반의 약점", () => {
  it("기간 안 첫 답만, 학생 수 먼저, 원인 후보 하나", () => {
    const r = (s: string, i: string, v: string, at: string, code: string, cause: string | null = null) => ({ student_id: s, item_id: i, verdict: v, created_at: at, cause, items: { parah_code: code } });
    const w = weakFrom([
      r("a", "1", "wrong", "1", "X", "pm"),
      r("a", "1", "correct", "2", "X"),
      r("b", "2", "wrong", "1", "X", "pm"),
      r("c", "3", "correct", "1", "Y"),
      r("c", "3", "wrong", "2", "Y"),
      r("a", "4", "wrong", "1", "Z", ""),
      r("a", "5", "wrong", "2", "Z", "g:sign"),
    ]);
    expect(w.map((x) => [x.code, x.students, x.wrongs, x.cause, x.causeN])).toEqual([
      ["X", 2, 2, "pm", 2],
      ["Z", 1, 2, "g:sign", 1],
    ]);
  });
});
