import { describe, expect, it } from "vitest";
import { passwordProblem } from "./password";

describe("새 비밀번호", () => {
  it("숫자 여섯 자리(생년월일 꼴)는 안 된다", () => expect(passwordProblem("100315", "100315")).not.toBe(""));
  it("짧으면 안 된다", () => expect(passwordProblem("ab12", "ab12")).not.toBe(""));
  it("같은 글자만은 안 된다", () => expect(passwordProblem("aaaaaaa", "aaaaaaa")).not.toBe(""));
  it("두 칸이 다르면 안 된다", () => expect(passwordProblem("parah2601", "parah2602")).not.toBe(""));
  it("글자를 섞으면 된다", () => expect(passwordProblem("snow0315", "snow0315")).toBe(""));
});
