import type { ReactNode } from "react";
import type { Palette } from "@/lib/platform/palettes";

// 학습지 템플릿 고르기 — 글자 대신 종이의 축소본으로(원장 12-15, 매쓰플랫의 디자인 고르기처럼).
// 축소본은 종이라 모서리가 곧고, 손이 닿는 카드만 은은하게 둥글다. 레드는 정석 레드 자리(세로 한 줄·기초선 왼쪽)에만.
// 조색 축소본은 지금 고른 팔레트로 칠한다.

export type Tpl = "basic" | "color" | "essay" | "drill" | "rebuild";

const W = 84;
const H = 119;
const INK = "#16150f";
const RED = "#c8102e";
const GRAY = "#b9b7b0";
const FAINT = "#dcdad4";

const R = ({ x, y, w, h, c = GRAY }: { x: number; y: number; w: number; h: number; c?: string }) => <rect x={x} y={y} width={w} height={h} fill={c} />;

// 문항 칸 하나: 번호 자리 + 글 두 줄
function Cell({ x, y, w, no = INK }: { x: number; y: number; w: number; no?: string }) {
  return (
    <g>
      <R x={x} y={y} w={3.2} h={2} c={no} />
      <R x={x + 4.6} y={y + 0.3} w={w - 5} h={0.7} />
      <R x={x + 4.6} y={y + 2} w={(w - 5) * 0.62} h={0.7} />
    </g>
  );
}

// 두 단의 문항 칸들. rows: 한 단에 몇 칸, top: 단이 시작하는 높이(왼쪽·오른쪽 따로)
function Columns({ rows, topL, topR, no = INK }: { rows: [number, number]; topL: number; topR: number; no?: string }) {
  const bottom = 111;
  const col = (x: number, top: number, n: number) =>
    Array.from({ length: n }, (_, i) => <Cell key={i} x={x} y={top + ((bottom - top) / n) * i} w={32} no={no} />);
  return (
    <g>
      <rect x={41.8} y={Math.min(topL, topR) - 1} width={0.35} height={bottom - Math.min(topL, topR)} fill={FAINT} />
      {col(6, topL, rows[0])}
      {col(45, topR, rows[1])}
    </g>
  );
}

const Foot = () => <R x={36} y={114} w={12} h={0.8} c={FAINT} />;

function Paper({ children }: { children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ws-mini" aria-hidden="true">
      <rect x={0} y={0} width={W} height={H} fill="#fff" />
      {children}
    </svg>
  );
}

// 기본: 종이 위를 가로지르는 먹·레드 헤더(v5)
function Basic({ split }: { split: 4 | 6 }) {
  const n = split === 4 ? 2 : 3;
  return (
    <Paper>
      <R x={6} y={6} w={12} h={1.4} c={INK} />
      <R x={6} y={10} w={28} h={5.6} c={INK} />
      {[17.4, 18.8, 20.2].map((y) => <R key={y} x={6} y={y} w={14} h={0.6} />)}
      <R x={6} y={22.4} w={20} h={4.8} c={INK} />
      <R x={38} y={14.5} w={15} h={1.8} c={INK} />
      <R x={38} y={17.6} w={17} h={0.9} />
      <R x={58.6} y={8} w={0.6} h={20} c={RED} />
      <R x={62} y={8} w={16} h={4} c={INK} />
      {[15, 18.6, 22.2, 25.8].map((y) => <R key={y} x={62} y={y} w={16} h={0.35} />)}
      <R x={0} y={30.4} w={6} h={0.9} c={RED} />
      <R x={6} y={30.4} w={78} h={0.9} c={INK} />
      <Columns rows={[n, n]} topL={36} topR={36} />
      <Foot />
    </Paper>
  );
}

// 조색: 왼쪽 단 첫 칸에 앉는 헤더, 둘째 낱말과 번호는 팔레트
function Color({ split, pal }: { split: 4 | 6; pal: Palette }) {
  const n = split === 4 ? 2 : 3;
  return (
    <Paper>
      <R x={6} y={6} w={8} h={1} c={pal.ink} />
      <R x={6} y={9} w={17} h={4.2} c={pal.ink} />
      <R x={6} y={15} w={13} h={3.6} c={pal.moss} />
      {[20.4, 21.6].map((y) => <R key={y} x={6} y={y} w={11} h={0.5} />)}
      <R x={26} y={9} w={11} h={1.4} c={pal.ink} />
      {[13, 16, 19, 22].map((y) => <R key={y} x={26} y={y} w={11} h={0.3} />)}
      <R x={39.2} y={8} w={0.5} h={15} c={RED} />
      <R x={6} y={25.4} w={4} h={0.8} c={RED} />
      <R x={10} y={25.4} w={30} h={0.8} c={pal.ink} />
      <Columns rows={[n, n]} topL={30} topR={8} no={pal.accent} />
      <Foot />
    </Paper>
  );
}

// 서술형: 왼쪽 기둥에 헤더, 한 단 세 문항
function Essay() {
  return (
    <Paper>
      <R x={6} y={6} w={14} h={104} c="#f3f2ee" />
      <R x={8} y={9} w={10} h={3.4} c={INK} />
      <R x={8} y={14} w={8} h={2.8} c={INK} />
      {[20, 21.4, 22.8].map((y) => <R key={y} x={8} y={y} w={9} h={0.5} />)}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <R x={25} y={8 + i * 34} w={3.2} h={2} c={INK} />
          <R x={29.6} y={8.3 + i * 34} w={46} h={0.7} />
          <R x={29.6} y={10 + i * 34} w={30} h={0.7} />
          {[0, 1, 2, 3].map((k) => <R key={k} x={29.6} y={18 + i * 34 + k * 3.6} w={48} h={0.25} c={FAINT} />)}
        </g>
      ))}
      <Foot />
    </Paper>
  );
}

// 연산형: 큰 낱말 하나, 3단 9문항
function Drill() {
  return (
    <Paper>
      <R x={6} y={6} w={44} h={8} c={INK} />
      <R x={56} y={8} w={22} h={1.2} />
      <R x={56} y={11} w={16} h={1.2} />
      <R x={6} y={17} w={78} h={0.8} c={INK} />
      {[0, 1, 2].map((c) =>
        [0, 1, 2].map((r) => <Cell key={`${c}${r}`} x={6 + c * 26} y={23 + r * 30} w={22} />),
      )}
      <Foot />
    </Paper>
  );
}

// 리빌드: 계단 헤더, 원 문항 위로 STEP 0·1·2
function Rebuild() {
  return (
    <Paper>
      {[0, 1, 2, 3].map((i) => <R key={i} x={6 + i * 9} y={22 - i * 4} w={9} h={4 + i * 4} c={i === 0 ? INK : "#8f8a7c"} />)}
      <R x={46} y={8} w={0.6} h={18} c={RED} />
      <R x={50} y={8} w={28} h={3.6} c={INK} />
      {[14, 17.4, 20.8].map((y) => <R key={y} x={50} y={y} w={28} h={0.35} />)}
      <R x={0} y={28.4} w={6} h={0.9} c={RED} />
      <R x={6} y={28.4} w={78} h={0.9} c={INK} />
      {[0, 1, 2, 3].map((i) => {
        const x = i % 2 ? 45 : 6;
        const y = i < 2 ? 34 : 73;
        return (
          <g key={i}>
            <R x={x} y={y} w={9} h={2.2} c={i === 0 ? INK : "#8f8a7c"} />
            <R x={x} y={y + 4} w={30} h={0.7} />
            <R x={x} y={y + 5.8} w={20} h={0.7} />
          </g>
        );
      })}
      <Foot />
    </Paper>
  );
}

// 나눔 축소본: 한 쪽에 몇 단 × 몇 칸. 헤더 모양은 템플릿 따라(위 띠 · 왼쪽 기둥 · 큰 낱말 띠).
export function SplitMini({ cols, rows, head = "strip" }: { cols: number; rows: number; head?: "strip" | "side" | "giant" }) {
  const x0 = head === "side" ? 12 : 3;
  const top = head === "giant" ? 12 : head === "side" ? 4 : 11;
  const w = (39 - x0) / cols;
  const h = (56 - top) / rows;
  return (
    <svg viewBox="0 0 42 59" className="ws-mini ws-mini-s" aria-hidden="true">
      <rect x={0} y={0} width={42} height={59} fill="#fff" />
      {head === "strip" && <rect x={3} y={3} width={36} height={6} fill="#eceae5" />}
      {head === "giant" && <rect x={3} y={3} width={22} height={6} fill="#d9d7d1" />}
      {head === "side" && <rect x={3} y={3} width={6} height={53} fill="#eceae5" />}
      {Array.from({ length: cols - 1 }, (_, c) => <rect key={c} x={x0 + w * (c + 1) - 0.9} y={top} width={0.3} height={56 - top} fill={FAINT} />)}
      {Array.from({ length: cols }, (_, c) =>
        Array.from({ length: rows }, (_, r) => (
          <g key={`${c}${r}`}>
            {r > 0 && cols === 1 ? <rect x={x0} y={top + h * r - 1} width={39 - x0} height={0.3} fill={FAINT} /> : null}
            <rect x={x0 + w * c} y={top + 1 + h * r} width={2.4} height={1.6} fill={INK} />
            <rect x={x0 + w * c + 3.4} y={top + 1.3 + h * r} width={Math.min(12, w - 5)} height={0.6} fill={GRAY} />
          </g>
        )),
      )}
    </svg>
  );
}

// 템플릿마다 고를 수 있는 나눔(원장 12-15). def = 기본
export const SPLITS: Record<Tpl, { n: number; cols: number; rows: number; sub: string }[]> = {
  basic: [
    { n: 4, cols: 2, rows: 2, sub: "풀이 칸 넓게" },
    { n: 6, cols: 2, rows: 3, sub: "2단 × 3" },
  ],
  color: [
    { n: 4, cols: 2, rows: 2, sub: "풀이 칸 넓게" },
    { n: 6, cols: 2, rows: 3, sub: "2단 × 3" },
  ],
  essay: [
    { n: 2, cols: 1, rows: 2, sub: "긴 서술" },
    { n: 3, cols: 1, rows: 3, sub: "한 쪽 세 문항" },
  ],
  drill: [
    { n: 4, cols: 2, rows: 2, sub: "식 쓸 자리" },
    { n: 6, cols: 2, rows: 3, sub: "한두 줄 계산" },
    { n: 9, cols: 3, rows: 3, sub: "3단 · 반복 연습" },
  ],
  rebuild: [
    { n: 2, cols: 2, rows: 1, sub: "계단 크게" },
    { n: 4, cols: 2, rows: 2, sub: "원 문항 + 셋" },
    { n: 6, cols: 2, rows: 3, sub: "계단 둘" },
  ],
};
export const SPLIT_DEF: Record<Tpl, number> = { basic: 4, color: 4, essay: 2, drill: 4, rebuild: 4 };
export const headKind = (t: Tpl) => (t === "essay" ? "side" : t === "drill" ? "giant" : "strip") as "strip" | "side" | "giant";

const TPLS: { v: Tpl; label: string; sub: string }[] = [
  { v: "basic", label: "기본", sub: "먹 · 정석 레드" },
  { v: "color", label: "조색", sub: "한 칸 헤더 · 팔레트" },
  { v: "essay", label: "서술형", sub: "왼쪽 기둥" },
  { v: "drill", label: "연산형", sub: "3단 9문항" },
  { v: "rebuild", label: "리빌드", sub: "오답 · 계단" },
];

export default function TemplatePick({ tpl, split, pal, noRebuild }: { tpl: Tpl; split: 4 | 6; pal: Palette; noRebuild?: boolean }) {
  const basicLike = tpl === "basic" || tpl === "color";
  return (
    <div className="ws-tplpick">
      <div className="ws-tplrow">
        <span className="ws-tl">템플릿</span>
        <div className="ws-tpls">
          {TPLS.filter((t) => !(noRebuild && t.v === "rebuild")).map((t) => (
            <label key={t.v} className="ws-tpl" title={t.sub}>
              <input type="radio" form="ws-builder" name="form" value={t.v} defaultChecked={tpl === t.v} />
              {t.v === "basic" ? <Basic split={split} /> : t.v === "color" ? <Color split={split} pal={pal} /> : t.v === "essay" ? <Essay /> : t.v === "drill" ? <Drill /> : <Rebuild />}
              <b>{t.label}</b>
              <small>{t.sub}</small>
            </label>
          ))}
        </div>
      </div>
      {basicLike && (
        <div className="ws-tplrow">
          <span className="ws-tl">나눔</span>
          <div className="ws-tpls">
            {([6, 4] as const).map((n) => (
              <label key={n} className="ws-tpl ws-tpl-s" title={n === 6 ? "2단 × 3" : "2단 × 2 · 풀이 칸 넓게"}>
                <input type="radio" form="ws-builder" name="split" value={n} defaultChecked={split === n} />
                <SplitMini cols={2} rows={n / 2} />
                <b>{n}분할</b>
                <small>{n === 6 ? "2단 × 3" : "풀이 칸 넓게"}</small>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const tplOf = (form: string, head: string | null | undefined): Tpl => (form === "basic" ? (head === "color" ? "color" : "basic") : (form as Tpl));
