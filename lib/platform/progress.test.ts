import { describe, expect, it } from "vitest";
import { canSubmit, inRange, itemState } from "./progress";

describe("itemState", () => {
  it("흐름", () => {
    expect(itemState([])).toEqual({ state: "open", tries: 0 });
    expect(itemState(["wrong"])).toEqual({ state: "retry", tries: 1 });
    expect(itemState(["wrong", "wrong"])).toEqual({ state: "wrong", tries: 2 });
    expect(itemState(["wrong", "correct"])).toEqual({ state: "correct", tries: 2 });
    expect(itemState(["pending"]).state).toBe("pending");
  });
  it("놓을 수 있는 상태", () => {
    expect(canSubmit("retry")).toBe(true);
    expect(canSubmit("wrong")).toBe(false);
    expect(canSubmit("pending")).toBe(false);
  });
  it("범위", () => {
    expect(inRange("0105", "0099", "0138")).toBe(true);
    expect(inRange("0139", "0099", "0138")).toBe(false);
  });
});
