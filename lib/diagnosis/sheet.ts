// 사전 진단 문항지(sheet) — 학생이 본 문항을 결과지가 그대로 다시 읽을 수 있는 한 벌의 기록.
//
// 왜 있나(원장 12-16): 진단은 주기적으로 고쳐진다. 원장 화면 결과지가 문항 파일을 직접 읽으면
// 문항을 고칠 때마다 예전 응답의 결과지가 새 문장으로 바뀌어 버린다. 그래서
//   1) 제출할 때 지금 문항지를 응답과 함께 저장하고(submissions.form_sheet),
//   2) 결과지는 저장된 문항지를 읽는다. 문항지가 없는 예전 응답만 판 번호로 다시 만든다.
// 문항을 고치는 사람은 lib/questionsV2.ts(또는 다음 판 파일)만 고치면 된다. 이 파일과 원장 화면은 손대지 않는다.
// 새 판(v3)을 만들 때도 문항 파일의 짜임(차원·모듈·공부 상황·자유 서술)이 같으면
// CURRENT 한 줄만 새 정의로 바꾼다. 짜임 자체가 새로 생길 때(예: 그림 고르기)만 결과지에 표시 방식을 더한다.

import { DIMS, INTERP, OPEN_QUESTIONS } from "../questions";
import {
  DIMS_V2,
  METACOG_GROUPS,
  MODULES,
  OPEN_V2,
  REF_AFTER_DIM,
  REF_ITEMS,
  ROMAN_V2,
  SECTION_NO,
  SITUATION,
  type DimensionV2,
  type ModuleDef,
  type OpenBlock,
  type ScaleItemV2,
  type SituationQ,
} from "../questionsV2";

export type SheetItem = {
  id: string; // 응답 키
  sec: string; // 섹션 이름 (예: "I 학습 동기")
  t: string; // 학생이 본 문장
  rev: string; // "정" · "역" · "정 / 역" · "·"
  belong: string; // 점수에 들어가는 곳
  ref?: boolean; // 참고 문항(점수 미포함)
};

export type FormSheet = {
  version: string; // "v1" | "v2" | …
  dims: { name: string; en: string; interp?: { hi: string; mid: string; lo: string } }[];
  metacogDim?: string; // 메타인지 세 묶음이 붙는 차원 이름
  modules: { id: string; name: string; en: string; note: string }[];
  items: SheetItem[];
  situation: { id: string; label: string; only?: "elemMid" | "high" }[];
  open: OpenBlock[]; // v1은 fields.id 가 배열 자리("0", "1", …)
  method: string;
};

const METHOD =
  "본 진단은 자기조절학습(MSLQ, Pintrich 외), 성장 마인드셋(Dweck), 끈기(Duckworth), 자기조절학습 단계 모형(Zimmerman) 등 검증된 학습심리 이론의 구성개념을 바탕으로 설계된 자기보고식 선별 도구입니다. 제시되는 점수는 본 도구의 내부 기준에 따른 상대적 프로파일이며, 전국 또래 집단 대비 백분위·T점수와 같은 표준화 규준을 제공하지 않습니다. 공인된 규준 점수가 필요하면 학지사 인싸이트 MLST-II 학습전략검사(청소년용, T점수 평균 50·표준편차 10) 등 표준화 검사 병행을 권합니다.";

// v2 짜임의 문항 정의로 문항지를 만든다. 다음 판도 짜임이 같으면 이 함수를 그대로 쓴다.
export function sheetFromDefs(defs: {
  version: string;
  dims: DimensionV2[];
  refItems: ScaleItemV2[];
  refAfterDim: number;
  modules: ModuleDef[];
  metacogFirstId?: string;
  situation: SituationQ[];
  open: OpenBlock[];
  roman: string[];
  sectionNo: { dims: number; modules: number };
  interp?: Record<string, { hi: string; mid: string; lo: string }>;
}): FormSheet {
  // 모듈에서 함께 쓰는 기존 문항: id → 소속 목록
  const borrowedBy = new Map<string, { where: string; rev: boolean }[]>();
  for (const m of defs.modules) {
    for (const b of m.borrowed) {
      const cell = m.cells.find((c) => c.key === b.cell)?.label ?? b.cell;
      const list = borrowedBy.get(b.id) ?? [];
      list.push({ where: `${m.name} · ${cell}`, rev: !!b.rev });
      borrowedBy.set(b.id, list);
    }
  }

  const items: SheetItem[] = [];
  defs.dims.forEach((d, di) => {
    const sec = `${defs.roman[defs.sectionNo.dims + di] ?? ""} ${d.name}`.trim();
    for (const it of d.items) {
      const extra = borrowedBy.get(it.id) ?? [];
      items.push({
        id: it.id,
        sec,
        t: it.t,
        rev: [it.rev ? "역" : "정", ...extra.map((e) => (e.rev ? "역" : "정"))].join(" / "),
        belong: [d.name, ...extra.map((e) => e.where)].join(" / "),
      });
    }
    if (di === defs.refAfterDim) {
      for (const r of defs.refItems) items.push({ id: r.id, sec, t: r.t, rev: "·", belong: "참고 문항 (점수 미포함)", ref: true });
    }
  });
  defs.modules.forEach((m, mi) => {
    const sec = `${defs.roman[defs.sectionNo.modules + mi] ?? ""} ${m.name}`.trim();
    for (const it of m.items) {
      items.push({
        id: it.id,
        sec,
        t: it.t,
        rev: it.rev ? "역" : "정",
        belong: `${m.name} · ${m.cells.find((c) => c.key === it.cell)?.label ?? it.cell}`,
      });
    }
  });

  const metacogDim = defs.metacogFirstId
    ? defs.dims.find((d) => d.items.some((it) => it.id === defs.metacogFirstId))?.name
    : undefined;

  return {
    version: defs.version,
    dims: defs.dims.map((d) => ({ name: d.name, en: d.en, interp: defs.interp?.[d.name] })),
    metacogDim,
    modules: defs.modules.map((m) => ({ id: m.id, name: m.name, en: m.en, note: m.note })),
    items,
    situation: defs.situation.map((q) => ({ id: q.id, label: q.label, ...(q.only ? { only: q.only } : {}) })),
    open: defs.open,
    method: METHOD,
  };
}

// 지금 학생 화면이 쓰는 문항지. 제출할 때 이것을 저장한다.
// 판을 올리면(v3) 여기 한 곳만 새 정의로 바꾼다.
export function currentSheet(): FormSheet {
  return sheetFromDefs({
    version: "v2",
    dims: DIMS_V2,
    refItems: REF_ITEMS,
    refAfterDim: REF_AFTER_DIM,
    modules: MODULES,
    metacogFirstId: METACOG_GROUPS[0]?.ids[0],
    situation: SITUATION,
    open: OPEN_V2,
    roman: ROMAN_V2,
    sectionNo: SECTION_NO,
    interp: INTERP,
  });
}

// v1(2026-11 이전) 문항지 — 그 판은 더 바뀌지 않는다.
export function v1Sheet(): FormSheet {
  const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
  const items: SheetItem[] = [];
  DIMS.forEach((d, di) =>
    d.items.forEach((it, ii) =>
      items.push({ id: `d${di}_i${ii}`, sec: `${roman[di + 1]} ${d.name}`, t: it.t, rev: it.rev ? "역" : "정", belong: d.name })
    )
  );
  return {
    version: "v1",
    dims: DIMS.map((d) => ({ name: d.name, en: d.en, interp: INTERP[d.name] })),
    modules: [],
    items,
    situation: [],
    open: OPEN_QUESTIONS.map((q, i) => ({ label: q, fields: [{ id: String(i) }] })),
    method: METHOD,
  };
}

// 저장된 문항지가 있으면 그것, 없으면(예전 응답) 판 번호로 다시 만든다.
export function sheetOf(row: { version?: string | null; form_sheet?: unknown }): FormSheet {
  const s = row.form_sheet as FormSheet | null | undefined;
  if (s && Array.isArray(s.items) && Array.isArray(s.dims)) return s;
  return !row.version || row.version === "v1" ? v1Sheet() : currentSheet();
}
