// 기출 머리 v5·한 칸 머리의 문안 — 단원과 학습지 성격에서 저절로 짓는다(parah-exam-typeset 12-14판: 기본값 문안 금지).
// 왼쪽 두 낱말·스탠자·세로 한 줄 = 단원(소단원 하나면 그 소단원, 여러 소단원이면 대단원 짝, 대단원을 넘나들면 넓은 짝).
// 가운데 두 줄 = 성격(유형순·섞기·시중교재 쌍둥이·자체교재·기출·오답·여러 단원).
// 스탠자: "|" 로 행, "||" 로 첫 낱말 밑과 둘째 낱말 밑을 나눈다. 줄표는 쓰지 않는다.

export type Copy = { word_a: string; word_b: string; stanza: string; spine: string };

const c = (word_a: string, word_b: string, a: string, b: string, spine: string): Copy => ({ word_a, word_b, stanza: `${a}||${b}`, spine });

// 소단원 — 유형 코드 앞 다섯 글자(P1-03-B → P1-03)
export const UNIT_COPY: Record<string, Copy> = {
  // Ⅰ 다항식 (원장 12-15 표본 승인)
  "P1-01": c("Expand", "Regroup", "A PRODUCT OPENS|TERM BY TERM,|AND NOTHING IS LOST.", "LIKE TERMS FIND EACH OTHER,|AND A SUM AND A PRODUCT|SAY THE REST.", "what opens term by term closes again by kind"),
  "P1-02": c("Hold", "Match", "TRUE FOR ONE X IS A GUESS.|TRUE FOR EVERY X|IS A LAW.", "DEGREE BY DEGREE,|THE TWO SIDES|MUST AGREE.", "true for every x, so every coefficient agrees"),
  "P1-03": c("Divide", "Remain", "A DIVISION LEAVES|ONE NUMBER BEHIND,|AND THAT NUMBER|STILL REMEMBERS.", "WHAT REMAINS|IS THE WHOLE,|SEEN SMALL.", "one number left, and it still knows the whole"),
  "P1-04": c("Zero", "Factor", "ONE VALUE OF X|MAKES THE WHOLE VANISH,|AND THAT VALUE|IS A DOOR.", "THROUGH IT, A FACTOR.|WHAT WAS ONE SHAPE|STANDS AS SEVERAL.", "where the whole vanishes, a factor stands"),
  // Ⅱ 방정식과 부등식
  "P2-05": c("Imagine", "Pair", "NO REAL NUMBER|SQUARES BELOW ZERO,|SO WE NAME ONE|AND CALL IT i.", "EVERY NUMBER HERE|HAS A MIRROR,|AND TOGETHER THEY ARE REAL.", "a number and its mirror, and the sum is real"),
  "P2-06": c("Reduce", "Solve", "A HIGH DEGREE|IS A TALL DOOR.|FIND ONE ROOT,|AND IT STEPS DOWN.", "WHAT IS LEFT|IS SMALL ENOUGH|TO ANSWER.", "one root found, and the degree comes down"),
  "P2-07": c("Judge", "Relate", "BEFORE ANY ROOT|IS FOUND,|ONE NUMBER TELLS|WHAT KIND THEY ARE.", "THE COEFFICIENTS|ALREADY KNOW|THEIR SUM AND THEIR PRODUCT.", "the roots are known before they are found"),
  "P2-08": c("Draw", "Meet", "A QUADRATIC|IS A CURVE|BEFORE IT IS|AN EQUATION.", "WHERE THE LINE|MEETS THE CURVE,|THE ROOTS STAND.", "every root is a place where two graphs meet"),
  "P2-09": c("Eliminate", "Substitute", "TWO UNKNOWNS,|TWO CONDITIONS.|LET ONE GO,|AND THE OTHER SPEAKS.", "PUT IT BACK,|AND THE ONE YOU LET GO|RETURNS ANSWERED.", "let one unknown go, and it comes back answered"),
  "P2-10": c("Compare", "Bound", "AN EQUATION|GIVES A POINT.|AN INEQUALITY|GIVES A STRETCH OF LINE.", "FIND WHERE IT BEGINS,|WHERE IT ENDS,|AND WHETHER THE ENDS BELONG.", "not one answer but a stretch of line, ends included or not"),
  // Ⅲ 경우의 수
  "P3-11": c("Count", "Branch", "COUNT EACH CASE|ONCE AND ONLY ONCE,|NOTHING TWICE,|NOTHING LEFT OUT.", "AT EVERY FORK|THE PATHS MULTIPLY,|AND THE TREE KEEPS COUNT.", "nothing twice, nothing left out, and the tree keeps count"),
  "P3-12": c("Arrange", "Order", "THE SAME FIVE PEOPLE,|A DIFFERENT LINE,|A DIFFERENT CASE.", "PLACE THE FIXED ONES FIRST,|THEN LET THE REST|FIND ROOM.", "where order matters, every line is new"),
  "P3-13": c("Choose", "Forget", "TO CHOOSE|IS TO ARRANGE|AND THEN FORGET|THE ORDER.", "DIVIDE BY THE WAYS|THE SAME GROUP|COULD HAVE STOOD.", "choose the group, and let the order go"),
  // Ⅳ 행렬
  "P4-14": c("Align", "Multiply", "A MATRIX IS A TABLE|THAT HAS LEARNED|TO CALCULATE.", "A ROW MEETS A COLUMN,|AND ONE NUMBER|IS BORN.", "row meets column, and the order cannot be swapped"),
  "P4-15": c("Repeat", "Cycle", "SQUARE IT ONCE,|SQUARE IT AGAIN,|AND WATCH|WHAT COMES BACK.", "A POWER THAT RETURNS|TO THE START|MAKES A CYCLE.", "multiply it again, until the pattern shows itself"),
  "P4-16": c("Claim", "Test", "A CLAIM ABOUT MATRICES|LOOKS LIKE ONE|ABOUT NUMBERS.", "ONE COUNTEREXAMPLE|IS ENOUGH|TO BREAK IT.", "numbers forgive the order, matrices do not"),
  // 특강
  "PS-17": c("Fold", "Step", "AN ABSOLUTE VALUE|FOLDS THE GRAPH|ALONG A LINE.", "A FLOOR FUNCTION|WALKS IN STEPS|AND NEVER SLOPES.", "fold it or step it, the graph still tells the truth"),
};

// 대단원 — 여러 소단원을 한 장에 담을 때
export const CHAPTER_COPY: Record<string, Copy> = {
  P1: c("Expand", "Factor", "MULTIPLY OUT,|AND THE SHAPE|BECOMES A LIST.", "TAKE IT APART,|AND THE LIST|BECOMES A SHAPE.", "what is multiplied out can be taken apart again"),
  P2: c("Equate", "Bound", "SET THEM EQUAL,|AND THE ROOTS|COME TO A POINT.", "SET THEM APART,|AND THE ANSWER|OPENS INTO A RANGE.", "equal, a point; unequal, a range"),
  P3: c("Arrange", "Choose", "LINE THEM UP,|AND THE ORDER|IS PART OF THE ANSWER.", "TAKE THEM AS A GROUP,|AND THE ORDER|FALLS AWAY.", "count with order, then count without it"),
  P4: c("Multiply", "Repeat", "ROW BY COLUMN,|TWO TABLES|MAKE A THIRD.", "DO IT AGAIN|AND AGAIN,|AND A PATTERN STEPS OUT.", "two tables make a third, and the third repeats"),
  PS: UNIT_COPY["PS-17"],
};

// 대단원을 넘나들거나 유형을 모를 때(다른 과정 포함)
export const WIDE_COPY: Copy = c("Read", "Reason", "READ THE QUESTION|UNTIL IT SHOWS|WHAT IT IS MADE OF.", "THEN REASON|ONE LINE AT A TIME,|AND THE ANSWER FOLLOWS.", "read until it shows its shape, then reason to the end");

export function unitCopy(codes: string[]): Copy {
  const units = [...new Set(codes.map((k) => k.slice(0, 5)).filter((u) => /^P[1-4S]-\d{2}$/.test(u)))];
  if (units.length === 1) return UNIT_COPY[units[0]] ?? WIDE_COPY;
  const chapters = [...new Set(units.map((u) => u.slice(0, 2)))];
  if (chapters.length === 1) return CHAPTER_COPY[chapters[0]] ?? WIDE_COPY;
  return WIDE_COPY;
}

// 가운데 두 줄 — 받는 학생이 이 종이를 받는 자리. {n} 은 문항 수(영어 낱말).
export type Character = "order" | "mix" | "market" | "own" | "exam" | "wrong" | "span";
export const LEADS: Record<Character, string> = {
  order: "{n}, in their order|the same steps, once more.",
  mix: "{n}, out of order|the tool is not named.",
  market: "after the page|the same question, new numbers.",
  own: "{n} from the book|and their twins beside them.",
  exam: "{n} from past papers|read as the real thing.",
  wrong: "{n} that slipped|now asked again.",
  span: "the whole chapter|read before the bell.",
};
// 예전 기본값 — 이미 저장된 학습지가 자동 문안으로 알아보고 문항 수를 다시 쓰게
const OLD_LEADS = ["{n} questions,|one evening.", "{n} question,|one evening."];

const EN = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const en = (n: number) => EN[n] ?? String(n);
export const fillLead = (t: string, n: number) => t.replace("{n}", en(n));

// 성격 고르기: 오답 > 시중교재 > 자체교재 > 기출 > 여러 소단원 > 섞기 > 유형순
export function characterOf(p: { wrong?: boolean; origin?: string; order?: string; codes: string[] }): Character {
  if (p.wrong) return "wrong";
  if (p.origin === "market") return "market";
  if (p.origin === "own") return "own";
  if (p.origin === "exam") return "exam";
  if (new Set(p.codes.map((k) => k.slice(0, 5))).size > 1) return "span";
  return p.order === "mix" || p.order === "mixall" ? "mix" : "order";
}

// 한 칸 값이 이 모듈이 지은 문안인가(원장이 고친 문안은 그대로 둔다)
const ALL: Copy[] = [...Object.values(UNIT_COPY), ...Object.values(CHAPTER_COPY), WIDE_COPY];
export function isCopyValue(field: "word_a" | "word_b" | "stanza" | "spine", v: string) {
  return ALL.some((x) => x[field] === v);
}

// 자동 가운데 두 줄이면 그 틀을 돌려준다(문항 수만 다시 쓰려고). 아니면 null.
export function leadTemplate(v: string): string | null {
  for (const t of [...Object.values(LEADS), ...OLD_LEADS]) {
    if (!t.includes("{n}")) {
      if (t === v) return t;
      continue;
    }
    const [pre, post] = t.split("{n}");
    if (v.startsWith(pre) && v.endsWith(post)) {
      const w = v.slice(pre.length, v.length - post.length);
      if (EN.includes(w) || /^\d+$/.test(w)) return t;
    }
  }
  return null;
}
