import { Solar } from "lunar-javascript";

// 학생 성향 참고용 사주(원장 12-16). 원장 관리 화면에서만, 상담에서 동의를 받은 학생만 계산한다.
// 결과는 저장하지 않고 화면을 열 때마다 생년월일로 다시 셈한다.
//
// 기준
// - 해와 달: 절입 시각으로 나눈다(입춘에 해가, 각 절에 달이 바뀜). 절입 시각표는 lunar-javascript(베이징 시각)라
//   한국 시각에서 한 시간을 빼서 견준다.
// - 날: 한국 날짜. 태어난 시각이 23:30 이후면 다음 날로 본다(자시는 23:30부터).
// - 시: 한국 표준시가 동경 135도라 서울(약 127도)과 30분쯤 어긋난다. 시의 경계를 30분 늦춰 자시 23:30~01:30.
// - 시각을 모르면 시주 없이 세 기둥만. 태어난 날이 절입일이면 달 기둥이 시각에 따라 바뀔 수 있다고 알린다.

export const STEM_HAN = "甲乙丙丁戊己庚辛壬癸";
export const STEM_KO = "갑을병정무기경신임계";
export const BRANCH_HAN = "子丑寅卯辰巳午未申酉戌亥";
export const BRANCH_KO = "자축인묘진사오미신유술해";
export const EL_KO = ["목", "화", "토", "금", "수"] as const;
export const EL_HAN = "木火土金水";

// 지지의 오행과 본기(지장간 가운데 주인 천간)
const BRANCH_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
const BRANCH_MAIN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];

export type Pillar = { stem: number; branch: number };
export type Saju = { year: Pillar; month: Pillar; day: Pillar; hour: Pillar | null; notes: string[] };

// 십성 다섯 무리: 비겁(나와 같음) 식상(내가 낳음) 재성(내가 다스림) 관성(나를 다스림) 인성(나를 낳음)
export const GROUPS = ["비겁", "식상", "재성", "관성", "인성"] as const;
const GOD_NAMES = [
  ["비견", "겁재"],
  ["식신", "상관"],
  ["편재", "정재"],
  ["편관", "정관"],
  ["편인", "정인"],
];

const JIE_KO: Record<string, string> = {
  立春: "입춘", 惊蛰: "경칩", 驚蟄: "경칩", 清明: "청명", 立夏: "입하", 芒种: "망종", 芒種: "망종",
  小暑: "소서", 立秋: "입추", 白露: "백로", 寒露: "한로", 立冬: "입동", 大雪: "대설", 小寒: "소한",
};

export const stemEl = (s: number) => Math.floor(s / 2);
export const branchEl = (b: number) => BRANCH_EL[b];

function parseGz(gz: string): Pillar {
  return { stem: STEM_HAN.indexOf(gz[0]), branch: BRANCH_HAN.indexOf(gz[1]) };
}

// 율리우스 일수(그레고리력). 2000-01-01 = 2451545 = 戊午일
function jdn(y: number, m: number, d: number) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

export function dayPillar(y: number, m: number, d: number): Pillar {
  const i = (((jdn(y, m, d) + 49) % 60) + 60) % 60;
  return { stem: i % 10, branch: i % 12 };
}

const ymd = (t: Date) => `${t.getUTCFullYear()}-${t.getUTCMonth() + 1}-${t.getUTCDate()}`;

export function computeSaju(birth: { y: number; m: number; d: number }, time: { h: number; mi: number } | null): Saju {
  const notes: string[] = [];
  const kstMin = time ? time.h * 60 + time.mi : 12 * 60;
  // 한국 시각을 '벽시계 그대로' UTC 칸에 담아 두고 날짜 계산만 한다
  const kst = new Date(Date.UTC(birth.y, birth.m - 1, birth.d, 0, kstMin));
  const bj = new Date(kst.getTime() - 60 * 60 * 1000);
  const lunar = Solar.fromYmdHms(bj.getUTCFullYear(), bj.getUTCMonth() + 1, bj.getUTCDate(), bj.getUTCHours(), bj.getUTCMinutes(), 0).getLunar();
  const year = parseGz(lunar.getYearInGanZhiExact());
  const month = parseGz(lunar.getMonthInGanZhiExact());

  if (!time) {
    const day0 = `${birth.y}-${birth.m}-${birth.d}`;
    for (const jie of [lunar.getPrevJie(false), lunar.getNextJie(false)]) {
      const s = jie.getSolar();
      const at = new Date(Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour() + 1, s.getMinute()));
      if (ymd(at) === day0) {
        const hh = String(at.getUTCHours()).padStart(2, "0");
        const mm = String(at.getUTCMinutes()).padStart(2, "0");
        notes.push(`태어난 날이 ${JIE_KO[jie.getName()] ?? "절입"}(${hh}:${mm})이라 태어난 시각에 따라 ${jie.getName() === "立春" ? "해와 달" : "달"} 기둥이 바뀔 수 있습니다.`);
      }
    }
  }

  let dd = { y: birth.y, m: birth.m, d: birth.d };
  if (time && kstMin >= 23 * 60 + 30) {
    const n = new Date(Date.UTC(birth.y, birth.m - 1, birth.d + 1));
    dd = { y: n.getUTCFullYear(), m: n.getUTCMonth() + 1, d: n.getUTCDate() };
  }
  const day = dayPillar(dd.y, dd.m, dd.d);

  let hour: Pillar | null = null;
  if (time) {
    const branch = Math.floor(((kstMin + 30) % 1440) / 120);
    hour = { stem: ((day.stem % 5) * 2 + branch) % 10, branch };
  }
  return { year, month, day, hour, notes };
}

// 일간이 다른 천간을 보는 자리(십성)
export function tenGod(dayStem: number, other: number): { group: number; name: string } {
  const rel = (stemEl(other) - stemEl(dayStem) + 5) % 5;
  const same = dayStem % 2 === other % 2;
  return { group: rel, name: GOD_NAMES[rel][same ? 0 : 1] };
}

export type Cell = { han: string; ko: string; el: number; god: string | null; group: number | null };
export type Column = { label: "시" | "일" | "월" | "년"; top: Cell; bottom: Cell } | { label: "시"; top: null; bottom: null };

export type Reading = {
  saju: Saju;
  dayStem: number;
  columns: Column[]; // 시 일 월 년(오른쪽에서 왼쪽으로 읽는 옛 순서 그대로 왼쪽이 시)
  elCount: number[]; // 오행 다섯, 보이는 글자 여섯 또는 여덟
  groupCount: number[]; // 십성 다섯 무리, 일간을 뺀 글자
  strength: { support: number; total: number; label: "강한 편" | "중간" | "약한 편" };
  chars: number; // 센 글자 수
};

const W_STEM = 1;
const W_BRANCH = { year: 1, month: 3, day: 2, hour: 1 } as const;

export function readSaju(saju: Saju): Reading {
  const ds = saju.day.stem;
  const cellStem = (s: number, isDay = false): Cell => ({
    han: STEM_HAN[s], ko: STEM_KO[s], el: stemEl(s),
    god: isDay ? "일간" : tenGod(ds, s).name, group: isDay ? null : tenGod(ds, s).group,
  });
  const cellBranch = (b: number): Cell => ({
    han: BRANCH_HAN[b], ko: BRANCH_KO[b], el: branchEl(b),
    god: tenGod(ds, BRANCH_MAIN[b]).name, group: tenGod(ds, BRANCH_MAIN[b]).group,
  });
  const col = (label: "시" | "일" | "월" | "년", p: Pillar) => ({ label, top: cellStem(p.stem, label === "일"), bottom: cellBranch(p.branch) });
  const columns: Column[] = [
    saju.hour ? col("시", saju.hour) : { label: "시", top: null, bottom: null },
    col("일", saju.day),
    col("월", saju.month),
    col("년", saju.year),
  ];

  const elCount = [0, 0, 0, 0, 0];
  const groupCount = [0, 0, 0, 0, 0];
  let support = 0;
  let total = 0;
  const pillars: [keyof typeof W_BRANCH, Pillar | null][] = [["year", saju.year], ["month", saju.month], ["day", saju.day], ["hour", saju.hour]];
  for (const [k, p] of pillars) {
    if (!p) continue;
    elCount[stemEl(p.stem)]++;
    elCount[branchEl(p.branch)]++;
    if (k !== "day") {
      const g = tenGod(ds, p.stem).group;
      groupCount[g]++;
      total += W_STEM;
      if (g === 0 || g === 4) support += W_STEM;
    }
    const gb = tenGod(ds, BRANCH_MAIN[p.branch]).group;
    groupCount[gb]++;
    total += W_BRANCH[k];
    if (gb === 0 || gb === 4) support += W_BRANCH[k];
  }
  const r = support / total;
  const label = r >= 0.55 ? "강한 편" : r <= 0.35 ? "약한 편" : "중간";
  return { saju, dayStem: ds, columns, elCount, groupCount, strength: { support, total, label }, chars: saju.hour ? 8 : 6 };
}

// 학생 생년월일(YYMMDD). 앞 두 자리가 올해보다 크면 1900년대(BirthPicker 와 같은 규칙)
export function parseBirth6(b: string, now = new Date()): { y: number; m: number; d: number } | null {
  if (!/^\d{6}$/.test(b)) return null;
  const yy = Number(b.slice(0, 2));
  const y = yy > now.getFullYear() % 100 ? 1900 + yy : 2000 + yy;
  const m = Number(b.slice(2, 4));
  const d = Number(b.slice(4, 6));
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return { y, m, d };
}

export function parseTime(t: string | null | undefined): { h: number; mi: number } | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h < 24 && mi < 60 ? { h, mi } : null;
}

export const pillarText = (p: Pillar) => `${STEM_HAN[p.stem]}${BRANCH_HAN[p.branch]}`;
