import { describe, it, expect } from "vitest";
import { currentSheet, sheetOf, v1Sheet } from "./sheet";
import { ALL_SCALE_ITEMS_V2, DIMS_V2, MODULES } from "../questionsV2";
import { TOTAL_QUESTIONS } from "../questions";

describe("진단 문항지", () => {
  it("지금 문항지는 학생 화면의 척도 문항을 빠짐없이 한 번씩 담는다", () => {
    const ids = currentSheet().items.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set(ALL_SCALE_ITEMS_V2.map((it) => it.id)));
  });

  it("차원·모듈 이름과 해석 문구를 함께 담는다", () => {
    const s = currentSheet();
    expect(s.dims.map((d) => d.name)).toEqual(DIMS_V2.map((d) => d.name));
    expect(s.dims.every((d) => d.interp?.hi && d.interp?.lo)).toBe(true);
    expect(s.modules.map((m) => m.id)).toEqual(MODULES.map((m) => m.id));
    expect(s.metacogDim).toBe("메타인지 · 자기점검");
  });

  it("저장된 문항지가 있으면 그것을 읽고, 없으면 판 번호로 만든다", () => {
    const saved = { ...currentSheet(), version: "v2-saved", items: [{ id: "x", sec: "I", t: "옛 문장", rev: "정", belong: "가" }] };
    expect(sheetOf({ version: "v2", form_sheet: saved }).items[0].t).toBe("옛 문장");
    expect(sheetOf({ version: "v2", form_sheet: null }).version).toBe("v2");
    expect(sheetOf({ version: null }).version).toBe("v1");
    expect(v1Sheet().items).toHaveLength(TOTAL_QUESTIONS);
  });
});
