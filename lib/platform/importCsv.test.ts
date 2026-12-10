import { describe, expect, it } from "vitest";
import { parseCsv, readSheetCsv } from "./importCsv";

describe("parseCsv", () => {
  it("따옴표 안 쉼표와 줄바꿈", () => {
    expect(parseCsv('a,"b, c",d\r\n1,"몫: 2x²-3x+6, 나머지: -5",x\n')).toEqual([
      ["a", "b, c", "d"],
      ["1", "몫: 2x²-3x+6, 나머지: -5", "x"],
    ]);
  });
});

describe("readSheetCsv", () => {
  it("올림포스 정답", () => {
    const csv = "번호,문항 코드,교재 번호,올림포스 유형,parah 코드,정답,답 종류,원장 확인,코드 메모\n" +
      "'0001,25646-0001,'01,O1-01-01,P1-01-0,②,객관식,,\n" +
      "'0071,25646-0071,서01,O1-01-서,P1-01-0,3x²-9x+6,식,,새로 정의한 연산\n";
    const p = readSheetCsv(csv);
    expect(p.kind).toBe("items");
    if (p.kind !== "items") return;
    expect(p.rows[0]).toMatchObject({ seq: "0001", book_no: "01", source_type: "O1-01-01", parah_code: "P1-01-0", answer: "②", answer_kind: "객관식" });
    expect(p.rows[1]).toMatchObject({ book_no: "서01", answer: "3x²-9x+6", memo: "새로 정의한 연산" });
  });
  it("마플 정답 — 번호 칸 이름이 비어 있다", () => {
    const csv = ",마플 유형,parah 코드,정답,답 종류,원장 확인,코드 메모,서술형 배점(단계별)\n'0005,M1-01-01,P1-01-0,'129,수,,,\n'0281,M1-02-23,P1-03-J,9,수,,,4·4·2\n";
    const p = readSheetCsv(csv);
    if (p.kind !== "items") throw new Error(p.kind);
    expect(p.rows[0]).toMatchObject({ seq: "0005", book_no: "0005", source_type: "M1-01-01", answer: "129" });
    expect(p.rows[1].step_points).toBe("4·4·2");
  });
  it("유형 체계 — 표지 줄은 건너뛴다", () => {
    const csv = "코드,단원,유형,대표 문항 (STEP 1),같은 유형 (STEP 2),자주 나오는 오답 경로 · 초안,개념 머리 (ELICIT),원장 확인,RADIX 대표,OPUS 대표,NEXT STEP (OPUS 입구)\n" +
      "P1-01-A,01 다항식,연립된 세 다항식의 합,7,\"1, 5\",부호,02 중학연산,,,,\n" +
      ",,,,,,,,,,\n기초 표지 — 체계 밖,,,,,,,,,,\nP1-01-0,01 다항식,\"덧셈·뺄셈, 곱셈공식 직접 전개\",,,,,,,,\n";
    const p = readSheetCsv(csv);
    if (p.kind !== "types") throw new Error(p.kind);
    expect(p.rows.map((r) => r.code)).toEqual(["P1-01-A", "P1-01-0"]);
    expect(p.rows[0].step2).toBe("1, 5");
  });
});
