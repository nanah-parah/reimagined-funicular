import { describe, expect, it } from "vitest";
import {
  buildReport,
  cleanLayout,
  examTitle,
  fmtScore,
  gradeLong,
  itemsFromLayout,
  markOf,
  pointSum,
  prepTitle,
  readChoiceLine,
  shortSchool,
  trapCause,
  type ReportRound,
  type Verdict,
} from "./schoolExam";
import { sampleRounds, SAMPLE_UNIT_ORDER } from "./schoolExamSample";

describe("이름", () => {
  it("학교 줄임", () => {
    expect(shortSchool("문일여고")).toBe("문일");
    expect(shortSchool("인천고")).toBe("인천");
    expect(shortSchool("숭덕여자고등학교")).toBe("숭덕");
    expect(shortSchool("만수중학교")).toBe("만수");
  });
  it("학년·시험 이름", () => {
    expect(gradeLong("고2")).toBe("고등학교 2학년");
    expect(gradeLong("중3")).toBe("중학교 3학년");
    expect(examTitle({ school: "문일여고", grade: "고2", year: 2025, semester: 2, kind: "기말" })).toBe("문일여고 2025 2학년 2학기 기말");
    expect(prepTitle("고1", 2, "기말")).toBe("고1 2학기 기말 대비");
  });
});

describe("OMR 구성", () => {
  it("객관식은 이어서, 서술형은 서1부터", () => {
    const items = itemsFromLayout(cleanLayout([{ kind: "객관식", count: 3, choices: 5, points: 4 }, { kind: "서술형", count: 2, points: 6 }]));
    expect(items.map((i) => i.label)).toEqual(["1", "2", "3", "서1", "서2"]);
    expect(items.map((i) => i.no)).toEqual([1, 2, 3, 4, 5]);
    expect(pointSum(items)).toBe(24);
  });
  it("서답형 접두어를 비우면 객관식 번호에 이어서", () => {
    const items = itemsFromLayout(cleanLayout([{ kind: "객관식", count: 2, prefix: "" }, { kind: "단답형", count: 2, prefix: "" }]));
    expect(items.map((i) => i.label)).toEqual(["1", "2", "3", "4"]);
  });
  it("구성을 바꿔도 같은 번호의 정답은 남는다", () => {
    const a = itemsFromLayout(cleanLayout([{ kind: "객관식", count: 2, points: 4 }]));
    a[1].answer = "3";
    const b = itemsFromLayout(cleanLayout([{ kind: "객관식", count: 3, points: 4 }]), a);
    expect(b[1].answer).toBe("3");
    expect(b[2].answer).toBe("");
  });
  it("잘못된 구성은 다듬는다", () => {
    expect(cleanLayout([{ kind: "?", count: 999, choices: 1 }])[0]).toMatchObject({ kind: "객관식", count: 60, choices: 2 });
    expect(cleanLayout("x")).toEqual([]);
  });
  it("객관식 한 줄", () => {
    expect(readChoiceLine("43521")).toEqual(["4", "3", "5", "2", "1"]);
    expect(readChoiceLine("4 3 0 ② 5")).toEqual(["4", "3", "", "2", "5"]);
    expect(readChoiceLine("4.3")).toEqual(["4", "", "3"]);
  });
});

describe("채점", () => {
  const obj = { kind: "객관식", answer_kind: "객관식" };
  const num = { kind: "서술형", answer_kind: "수" };
  it("객관식·서답형·무응답", () => {
    expect(markOf(obj, "3", "3")).toBe("correct");
    expect(markOf(obj, "③", "3")).toBe("correct");
    expect(markOf(obj, "3", "4")).toBe("wrong");
    expect(markOf(obj, "3", "")).toBe("blank");
    expect(markOf(num, "4/3", "8/6")).toBe("correct");
    expect(markOf(num, "", "5")).toBe("pending");
  });
  it("오답 원인은 사전 값과 같을 때만", () => {
    const traps = [{ value: "2", cause: "sign" }, { value: "5", cause: "half" }];
    expect(trapCause(obj, "3", "2", traps)).toBe("sign");
    expect(trapCause(obj, "3", "4", traps)).toBe("");
    expect(trapCause(num, "-12", "12", [{ value: "12", cause: "pm" }])).toBe("pm");
  });
  it("점수 표기", () => {
    expect(fmtScore(64.4)).toBe("64.4");
    expect(fmtScore(90)).toBe("90.0");
    expect(fmtScore(64.25)).toBe("64.25");
  });
});

// 원장 양식(정민주 고2)의 단원 표를 그대로 다시 세운다: 단원별 출제·오답 수만 맞추면 순서·집중·문장이 같아야 한다.
function roundsFrom(units: [string, number, number][], blanks: number): ReportRound[] {
  const items = [] as ReportRound["exam"]["items"];
  const marks: Record<string, { verdict: Verdict }> = {};
  let b = blanks;
  units.forEach(([u, asked, missed]) => {
    for (let i = 0; i < asked; i++) {
      const id = `${u}-${i}`;
      items.push({ id, no: items.length + 1, kind: "객관식", label: String(items.length + 1), points: 1, unit: u, topic: "" });
      marks[id] = { verdict: i < missed ? (b-- > 0 ? "blank" : "wrong") : "correct" };
    }
  });
  return [{ exam: { id: "e", school: "가람고", grade: "고2", year: 2025, semester: 2, kind: "기말", items }, ord: 1, takenOn: "2026-11-20", marks }];
}

describe("누적 성적표", () => {
  const order = SAMPLE_UNIT_ORDER;
  const MINJU: [string, number, number][] = [
    ["연속·미분계수와 미분가능성", 10, 5],
    ["극대·극소와 최대·최소", 13, 5],
    ["방정식·부등식의 활용", 16, 3],
    ["속도·가속도와 변화율", 21, 2],
    ["부정적분", 16, 0],
    ["정적분", 33, 7],
    ["정적분의 활용(넓이)", 21, 7],
  ];
  it("단원 표: 오답률 순, 글자는 학원 단원 순서, 집중 단원 셋", () => {
    const rep = buildReport(roundsFrom(MINJU, 7), order);
    expect(rep.units.map((u) => `${u.letter}${Math.round(u.rate * 100)}`)).toEqual(["A50", "B38", "G33", "F21", "C19", "D10", "E0"]);
    expect(rep.units.filter((u) => u.focus).map((u) => u.letter)).toEqual(["A", "B", "G"]);
    expect(rep.total).toBe(130);
    expect(rep.correct).toBe(101);
    expect(rep.missed).toBe(29);
    const text = rep.summary.map((s) => s.t).join("");
    expect(text).toContain("기출 1회 130문항 중 29문항을 틀렸습니다(무응답 7문항 포함).");
    expect(text).toContain("연속·미분계수와 미분가능성(10문항 중 5문항), 극대·극소와 최대·최소(13문항 중 5문항), 정적분의 활용(넓이)(21문항 중 7문항)입니다.");
    expect(text).toContain("속도·가속도와 변화율, 부정적분 단원은 오답이 15% 이하입니다.");
  });
  it("같은 오답률이면 오답 수가 많은 단원 먼저(차효림 F·D 42%)", () => {
    const rep = buildReport(roundsFrom([["유리함수", 24, 10], ["함수와 일대일대응", 12, 5]], 0), ["함수와 일대일대응", "유리함수"]);
    expect(rep.units.map((u) => u.name)).toEqual(["유리함수", "함수와 일대일대응"]);
  });
  it("회차: 응시 순서, 오답과 무응답은 따로, 실점 단원 글자, 점수는 배점 합", () => {
    const rounds = sampleRounds();
    const rep = buildReport(rounds, order);
    expect(rep.rounds).toHaveLength(6);
    for (const r of rep.rounds) {
      expect(r.max).toBeCloseTo(100, 5);
      expect(r.score).toBeLessThanOrEqual(r.max);
    }
    expect(rep.rounds.reduce((a, r) => a + r.wrong + r.blank, 0)).toBe(rep.missed);
    expect(rep.units.reduce((a, u) => a + u.missed, 0)).toBe(rep.missed);
    expect(rep.kinds).toBe("선택형·서답형");
  });
  it("자주 틀린 유형: 2회 이상만, 많이 틀린 순·같으면 비율 순, 문항 표기는 학교 줄임 + 번호", () => {
    const items = [
      { id: "a", no: 1, kind: "객관식", label: "13", points: 4, unit: "정적분", topic: "정적분으로 정의된 함수" },
      { id: "b", no: 2, kind: "서술형", label: "서2", points: 6, unit: "정적분", topic: "정적분으로 정의된 함수" },
      { id: "c", no: 3, kind: "객관식", label: "14", points: 4, unit: "정적분", topic: "정적분의 계산" },
    ];
    const rep = buildReport(
      [{ exam: { id: "e", school: "문일여고", grade: "고2", year: 2025, semester: 2, kind: "기말", items }, ord: 1, takenOn: "2026-11-20", marks: { a: { verdict: "wrong" }, b: { verdict: "blank" }, c: { verdict: "wrong" } } }],
      order,
    );
    expect(rep.topics).toEqual([{ name: "정적분으로 정의된 함수", unit: "정적분", missed: 2, asked: 2, refs: ["문일 13", "문일 서2"] }]);
    expect(rep.summary.find((s) => s.b)?.t).toBe("정적분으로 정의된 함수");
    expect(rep.summary.map((s) => s.t).join("")).toContain("정적분으로 정의된 함수로, 2회 출제 중 2회 틀렸습니다.");
  });
  it("다 맞히면 한 문장", () => {
    const rep = buildReport(roundsFrom([["정적분", 5, 0]], 0), order);
    expect(rep.summary.map((s) => s.t).join("")).toBe("기출 1회 5문항을 모두 맞혔습니다.");
  });
});
