import { describe, expect, it } from "vitest";
import { issueKey, lastSeqByIssue, progressOf, roundKey, verdictsByRound, type HubAttempt } from "./hub";

const at = (item_id: string, verdict: "correct" | "wrong" | "pending", t: string, round = 1, seq = "0001"): HubAttempt => ({
  item_id, verdict, created_at: `2026-12-0${t}T01:00:00Z`, code: "", twin_step: null, textbook_id: "B", book: "책", seq, round,
});

describe("회독 — 회차마다 따로 센다", () => {
  const rows = [at("x", "correct", "1"), at("y", "wrong", "1"), at("x", "wrong", "5", 2, "0003")];
  const v = verdictsByRound(rows);
  it("1회독 열쇠는 문항 id 그대로", () => expect(roundKey("x")).toBe("x"));
  it("2회독 진행은 1회독 정답을 끌어오지 않는다", () => {
    expect(progressOf(["x", "y"], v, 1)).toMatchObject({ done: 1, total: 2 });
    expect(progressOf(["x", "y"], v, 2)).toMatchObject({ done: 0, total: 2, rate: 0 }); // 한 번 틀림은 아직 다시 놓을 수 있음
  });
  it("최근진도도 회차마다", () => {
    const last = lastSeqByIssue(rows);
    expect(last.get(issueKey("B", 1))).toBe("0001");
    expect(last.get(issueKey("B", 2))).toBe("0003");
  });
});
