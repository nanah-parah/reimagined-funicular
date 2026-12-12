// 견본 성적표용 가짜 시험 한 벌(원장 12-12: 실제 기출이 들어오기 전, 그릇을 가짜로 확인).
// 학교 이름·학생 이름은 모두 지어낸 것이다. 같은 씨앗이면 언제나 같은 결과가 나온다.
import { examTitle, type ReportRound, type ReportItem, type Verdict } from "./schoolExam";

const UNITS: [string, string[], number][] = [
  ["연속·미분계수와 미분가능성", ["미분계수의 정의", "미분가능성"], 0.4],
  ["극대·극소와 최대·최소", ["함수의 증가와 감소", "극대와 극소", "최대와 최소"], 0.35],
  ["방정식·부등식의 활용", ["방정식의 실근의 개수", "부등식의 증명"], 0.18],
  ["속도·가속도와 변화율", ["속도와 위치·거리", "변화율"], 0.12],
  ["부정적분", ["부정적분"], 0.05],
  ["정적분", ["정적분의 계산", "정적분의 성질", "정적분으로 정의된 함수"], 0.22],
  ["정적분의 활용(넓이)", ["두 곡선(직선) 사이의 넓이", "곡선과 축 사이의 넓이"], 0.3],
];
export const SAMPLE_UNIT_ORDER = UNITS.map((u) => u[0]);

const SCHOOLS: [string, number, number][] = [
  ["가람여고", 16, 5],
  ["누리고", 17, 4],
  ["솔내고", 18, 5],
  ["한빛고", 15, 5],
  ["다온여고", 19, 5],
  ["마루고", 16, 5],
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function sampleRounds(seed = 7): ReportRound[] {
  const r = rng(seed);
  return SCHOOLS.map(([school, nObj, nEss], k) => {
    const items: ReportItem[] = [];
    const objPts = Array.from({ length: nObj }, () => 3.5 + Math.round(r() * 10) / 10);
    const left = 100 - objPts.reduce((a, b) => a + b, 0);
    const essPts = Array.from({ length: nEss }, (_, i) => (i < nEss - 1 ? Math.round((left / nEss) * 10) / 10 : 0));
    essPts[nEss - 1] = Math.round((left - essPts.slice(0, -1).reduce((a, b) => a + b, 0)) * 10) / 10;
    const pick = () => {
      // 범위 앞쪽(극한·미분)은 적게, 적분 쪽은 많이 — 기말 시험지 모양
      const w = [1, 2, 2, 3, 2, 5, 3];
      let x = r() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return i;
      return 5;
    };
    const unitIx = Array.from({ length: nObj + nEss }, pick).sort((a, b) => a - b);
    unitIx.forEach((u, i) => {
      const [unit, topics] = UNITS[u];
      const ess = i >= nObj;
      items.push({
        id: `s${k}-${i}`,
        no: i + 1,
        kind: ess ? "서술형" : "객관식",
        label: ess ? `서${i - nObj + 1}` : String(i + 1),
        points: ess ? essPts[i - nObj] : objPts[i],
        unit,
        topic: topics[Math.floor(r() * topics.length)],
      });
    });
    const marks: Record<string, { verdict: Verdict }> = {};
    for (const it of items) {
      const p = UNITS.find((u) => u[0] === it.unit)![2] * (it.kind === "서술형" ? 1.4 : 1);
      const x = r();
      marks[it.id] = { verdict: x < p * 0.25 && it.kind === "서술형" ? "blank" : x < p ? "wrong" : "correct" };
    }
    const exam = { id: `sample-${k}`, school, grade: "고2", year: 2025, semester: 2, kind: k === 1 ? "중간" : "기말", course: "미적분Ⅰ", items };
    return { exam, ord: k + 1, takenOn: `2026-11-${String(16 + k * 3).padStart(2, "0")}`, marks };
  });
}

export const SAMPLE = {
  student: "견본 학생",
  grade: "고2",
  title: "고2 2학기 기말 대비",
  course: "미적분Ⅰ",
  scope: "도함수의 활용 ∼ 정적분의 활용",
  titles: () => sampleRounds().map((r) => examTitle(r.exam)),
};
