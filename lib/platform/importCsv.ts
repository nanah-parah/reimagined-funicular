// 시트에서 내려받은 CSV를 교재 문항·유형 체계로 읽는다. 순수 함수(테스트 대상).
// 시중교재는 번호·정답·유형만 들어온다. 문제 원문 칸은 받지 않는다.

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

const clean = (v: string | undefined) => (v ?? "").trim().replace(/^'/, "");

export type ItemRow = {
  seq: string;
  book_no: string;
  item_code: string;
  source_type: string;
  parah_code: string;
  answer: string;
  answer_kind: string;
  director_check: string;
  memo: string;
  step_points: string;
};

export type TypeRow = {
  code: string;
  unit: string;
  name: string;
  step1: string;
  step2: string;
  wrong_paths: string;
  concept_head: string;
  radix_rep: string;
  opus_rep: string;
  next_step: string;
  director_check: string;
};

export type Parsed =
  | { kind: "items"; rows: ItemRow[]; skipped: number }
  | { kind: "types"; rows: TypeRow[]; skipped: number }
  | { kind: "unknown"; reason: string };

export function readSheetCsv(text: string): Parsed {
  const table = parseCsv(text);
  if (table.length < 2) return { kind: "unknown", reason: "줄이 비어 있습니다." };
  const head = table[0].map((h) => h.trim());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const body = table.slice(1);

  // 유형 체계: 코드·단원·유형
  if (col("코드") >= 0 && col("유형") >= 0 && col("정답") < 0) {
    const c = {
      code: col("코드"), unit: col("단원"), name: col("유형"), step1: col("대표 문항 (STEP 1)"),
      step2: col("같은 유형 (STEP 2)"), wrong: head.findIndex((h) => h.startsWith("자주 나오는 오답")),
      concept: head.findIndex((h) => h.startsWith("개념 머리")), radix: col("RADIX 대표"), opus: col("OPUS 대표"),
      next: head.findIndex((h) => h.startsWith("NEXT STEP")), check: col("원장 확인"),
    };
    const rows: TypeRow[] = [];
    let skipped = 0;
    for (const r of body) {
      const code = clean(r[c.code]);
      if (!/^P\d-\d{2}-[A-Z0-9]+$/.test(code) || !clean(r[c.name])) { skipped++; continue; }
      const g = (i: number) => (i >= 0 ? clean(r[i]) : "");
      rows.push({
        code, unit: g(c.unit), name: g(c.name), step1: g(c.step1), step2: g(c.step2),
        wrong_paths: g(c.wrong), concept_head: g(c.concept), radix_rep: g(c.radix), opus_rep: g(c.opus),
        next_step: g(c.next), director_check: g(c.check),
      });
    }
    return { kind: "types", rows, skipped };
  }

  // 교재 정답: 정답·parah 코드가 있어야 한다. 번호 칸은 '번호' 또는 이름 없는 첫 칸.
  const answer = col("정답");
  if (answer < 0) return { kind: "unknown", reason: "‘정답’ 칸을 찾지 못했습니다." };
  let seqCol = col("번호");
  if (seqCol < 0 && head[0] === "") seqCol = 0;
  if (seqCol < 0) return { kind: "unknown", reason: "‘번호’ 칸을 찾지 못했습니다." };
  const c = {
    book: col("교재 번호"), code: col("문항 코드"),
    source: head.findIndex((h, i) => i !== col("유형") && h.endsWith("유형") && h !== "답 종류"),
    parah: col("parah 코드"), kind: col("답 종류"), check: col("원장 확인"), memo: col("코드 메모"),
    points: head.findIndex((h) => h.startsWith("서술형 배점")),
  };
  const rows: ItemRow[] = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const r of body) {
    const seq = clean(r[seqCol]);
    const ans = clean(r[answer]);
    if (!seq || !ans || seen.has(seq)) { skipped++; continue; }
    seen.add(seq);
    const g = (i: number) => (i >= 0 ? clean(r[i]) : "");
    rows.push({
      seq, book_no: g(c.book) || seq, item_code: g(c.code), source_type: g(c.source), parah_code: g(c.parah),
      answer: ans, answer_kind: g(c.kind) || "수", director_check: g(c.check), memo: g(c.memo), step_points: g(c.points),
    });
  }
  return { kind: "items", rows, skipped };
}
