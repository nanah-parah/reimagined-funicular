import { describe, expect, it } from "vitest";
import type { Verdict } from "./grading";
import { buildLadder, currentTwin, wrongOrigins, type Twin } from "./rebuild";

const at = (n: number) => `2026-12-0${n}T10:00:00Z`;

describe("wrongOrigins", () => {
  it("두 번 놓친 문항만 유형별로, 최근 것부터", () => {
    const m = wrongOrigins([
      { item_id: "a", code: "P1-03-B", verdict: "wrong", created_at: at(1), twin_step: null },
      { item_id: "a", code: "P1-03-B", verdict: "wrong", created_at: at(2), twin_step: null },
      { item_id: "b", code: "P1-03-B", verdict: "wrong", created_at: at(3), twin_step: null },
      { item_id: "b", code: "P1-03-B", verdict: "wrong", created_at: at(4), twin_step: null },
      { item_id: "c", code: "P1-03-D", verdict: "wrong", created_at: at(1), twin_step: null },
      { item_id: "c", code: "P1-03-D", verdict: "correct", created_at: at(2), twin_step: null },
      { item_id: "t", code: "P1-03-D", verdict: "wrong", created_at: at(1), twin_step: 0 },
      { item_id: "t", code: "P1-03-D", verdict: "wrong", created_at: at(2), twin_step: 0 },
    ]);
    expect([...m.keys()]).toEqual(["P1-03-B"]);
    expect(m.get("P1-03-B")!.map((o) => o.id)).toEqual(["b", "a"]);
  });
});

describe("buildLadder", () => {
  const twins: Twin[] = [
    { id: "s0", code: "P1-03-B", step: 0, twin_of: null },
    { id: "s0x", code: "P1-03-B", step: 0, twin_of: "o" },
    { id: "s1", code: "P1-03-B", step: 1, twin_of: null },
    { id: "s2", code: "P1-03-B", step: 2, twin_of: null },
    { id: "z", code: "P1-03-C", step: 0, twin_of: null },
  ];
  const origins = [{ id: "o", code: "P1-03-B", at: at(2) }];
  const v = (m: Record<string, Verdict[]>) => (id: string) => m[id] ?? [];

  it("씨앗이 이 문항인 쌍둥이를 먼저, 처음엔 STEP 0", () => {
    const l = buildLadder("P1-03-B", origins, twins, v({}));
    expect(l.rungs.map((r) => r.twin?.id)).toEqual(["s0x", "s1", "s2"]);
    expect(l.stage).toBe(0);
    expect(l.status).toBe("climbing");
    expect(currentTwin(l)?.id).toBe("s0x");
    expect(l.rungs[1].open).toBe(false);
  });

  it("맞힌 단계를 넘어 다음 단계가 열린다", () => {
    const l = buildLadder("P1-03-B", origins, twins, v({ s0x: ["correct"] }));
    expect(l.stage).toBe(1);
    expect(currentTwin(l)?.id).toBe("s1");
  });

  it("한 단계를 두 번 놓치면 같은 단계의 다른 쌍둥이로", () => {
    const l = buildLadder("P1-03-B", origins, twins, v({ s0x: ["wrong", "wrong"] }));
    expect(l.rungs[0].twin?.id).toBe("s0");
    expect(l.status).toBe("climbing");
  });

  it("같은 단계 쌍둥이를 다 놓치면 막힘 — 선생님 몫", () => {
    const l = buildLadder("P1-03-B", origins, twins, v({ s0x: ["wrong", "wrong"], s0: ["wrong", "wrong"] }));
    expect(l.status).toBe("stuck");
    expect(currentTwin(l)).toBeNull();
  });

  it("모두 맞히면 다시 세움", () => {
    const l = buildLadder("P1-03-B", origins, twins, v({ s0x: ["correct"], s1: ["wrong", "correct"], s2: ["correct"] }));
    expect(l.status).toBe("rebuilt");
    expect(l.stage).toBe(3);
  });

  it("쌍둥이가 없는 유형은 씨앗 없음", () => {
    expect(buildLadder("P1-03-J", [{ id: "q", code: "P1-03-J", at: at(1) }], twins, v({})).status).toBe("no-seed");
  });

  it("STEP 3 쌍둥이가 있으면 계단이 넷", () => {
    const l = buildLadder("P1-03-B", origins, [...twins, { id: "s3", code: "P1-03-B", step: 3, twin_of: null }], v({}));
    expect(l.rungs).toHaveLength(4);
  });
  it("기초 유형(STEP 0·1만)은 2단 계단", () => {
    const base: Twin[] = [
      { id: "b0", code: "P1-01-0", step: 0, twin_of: null },
      { id: "b1", code: "P1-01-0", step: 1, twin_of: null },
    ];
    const o = [{ id: "q", code: "P1-01-0", at: at(1) }];
    const l = buildLadder("P1-01-0", o, base, v({ b0: ["correct"], b1: ["correct"] }));
    expect(l.rungs.map((r) => r.step)).toEqual([0, 1]);
    expect(l.status).toBe("rebuilt");
  });
});

describe("원인 후보에 맞는 쌍둥이부터", () => {
  it("ORIGIN 의 원인 함정이 든 쌍둥이가 씨앗 쌍둥이보다 먼저", () => {
    const twins: Twin[] = [
      { id: "t0a", code: "C", step: 0, twin_of: "o", traps: [] },
      { id: "t0b", code: "C", step: 0, twin_of: null, traps: ["pm"] },
      { id: "t1a", code: "C", step: 1, twin_of: null, traps: [] },
    ];
    const o = [{ id: "o", code: "C", at: "2026-12-01T00:00:00Z" }];
    expect(buildLadder("C", o, twins, () => [], "pm").rungs[0].twin?.id).toBe("t0b");
    expect(buildLadder("C", o, twins, () => []).rungs[0].twin?.id).toBe("t0a");
    expect(buildLadder("C", o, twins, () => [], "g:sign").rungs[0].twin?.id).toBe("t0a");
  });
});
