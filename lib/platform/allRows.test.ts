import { describe, expect, it } from "vitest";
import { allRows } from "./allRows";

const fake = (n: number) => () => ({
  range: async (from: number, to: number) => ({ data: Array.from({ length: Math.max(0, Math.min(n, to + 1) - from) }, (_, i) => from + i), error: null }),
});

describe("1000줄 넘게 읽기", () => {
  it("2500줄을 세 번에 나눠 끝까지", async () => {
    const r = await allRows<number>(fake(2500));
    expect(r.length).toBe(2500);
    expect(r[2499]).toBe(2499);
  });
  it("딱 1000줄이면 한 번 더 묻고 끝", async () => {
    expect((await allRows<number>(fake(1000))).length).toBe(1000);
  });
  it("max 에서 멈춘다", async () => {
    expect((await allRows<number>(fake(5000), 1500)).length).toBe(1500);
  });
});
