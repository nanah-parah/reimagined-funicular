import "katex/dist/katex.min.css";
import "./worksheet.css";
import type { CSSProperties, ReactNode } from "react";
import { FORMS, paginate, STEP_TAG, type Form, type Head, type Split } from "@/lib/platform/worksheet";
import { palette, paletteVars } from "@/lib/platform/palettes";
import { mathText, splitChoices } from "@/lib/platform/mathText";
import { STEP_NOTE } from "@/lib/platform/rebuild";
import { verseLine } from "@/lib/platform/verses";

// 파라 학습지 패밀리 — xelatex 원본(A_strip·B_sidebar·C_giant·D_ladder)을 A4 HTML 로 옮긴 것.
// 마스트헤드는 원본 tikz 좌표를 그대로 쓴다: 가로 905 단위 = 본문 폭 178mm, 글자는 기준선에 앉힌다.
// 색은 구조에만, 문항 본문은 어떤 팔레트에서도 먹색.

export type SheetItem = {
  body: string | null; // $…$ 가 섞인 본문. 없으면 ref 로 '교재에서 풀기'
  choices?: string; // 줄마다 하나
  points?: number | null;
  ref?: string; // "마플시너지 0257"
  group?: string; // 리빌드: 계단 하나(유형)마다 한 쪽
  step?: number | null; // 리빌드: null = ORIGIN
  origin?: string; // 리빌드 ORIGIN 오른쪽 메모 "학습지 03 · 02번"
};

export type Mast = {
  word_a: string;
  word_b: string;
  lead: string;
  stanza: string;
  category: string;
  title: string;
  note: string;
  name?: string;
  total?: number | null; // 연산형 score 칸 "/ 9"
  spine?: string; // 기출 머리·리빌드 계단의 세로 한 줄 (정석 레드)
  date?: string | null; // 헤더 date 칸 — "2026-12-11". 비면 적지 않음
};

// 헤더에 적는 날짜: 2026.12.11
const dateText = (d?: string | null) => (d ? d.replace(/-/g, ".") : "");

const PHONE_A = "010 ·";
const PHONE_B = "( 3975, 4975 )";
const HEAVY = "'Archivo Black', 'Arial Black', sans-serif";
const LABEL = "Archivo, 'Helvetica Neue', Arial, sans-serif";
const KR = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', sans-serif";
const lines = (s: string) => s.split("|").map((t) => t.trim()).filter(Boolean);
const PT = 0.3528; // 1pt = 0.3528mm
// 정석 레드: 머리의 단 하나의 포인트(12-13 확정). 세로 한 줄과 첫 쪽 기초선의 왼쪽 여백 구간에만, 팔레트와 상관없이.
const RED = "var(--ws-red)";
const EXAM_INK = { "--ws-ink": "#16150f", "--ws-moss": "#16150f", "--ws-wood": "#16150f", "--ws-line": "#8e8d88", "--ws-steel": "#8e8d88" };

// 종이 끝까지 닿는 머리선: 좌우 여백 16mm 를 905 단위로
const BLEED = (16 / 178) * 905 + 2;

type TProps = { x: number; y: number; f: number; font?: "heavy" | "med" | "reg" | "kr"; fill?: string; anchor?: "start" | "middle" | "end"; children: ReactNode; transform?: string };
function T({ x, y, f, font = "reg", fill = "var(--ws-ink)", anchor = "start", children, transform }: TProps) {
  const family = font === "heavy" ? HEAVY : font === "kr" ? KR : LABEL;
  const weight = font === "med" ? 700 : 400;
  return (
    <text x={x} y={y} fontFamily={family} fontWeight={weight} fontSize={f} fill={fill} textAnchor={anchor} transform={transform}>
      {children}
    </text>
  );
}

function Phone({ x, y, f, anchor }: { x: number; y: number; f: number; anchor?: "start" | "end" }) {
  return (
    <text x={x} y={y} fontSize={f} textAnchor={anchor} fontFamily={LABEL}>
      <tspan fill="var(--ws-line)">{PHONE_A}</tspan>
      <tspan fill="var(--ws-ink)" fontFamily={HEAVY} dx={f * 0.25}>
        {PHONE_B}
      </tspan>
    </text>
  );
}

const L = ({ x1, y1, x2, y2, w = 0.6, c = "var(--ws-line)" }: { x1: number; y1: number; x2: number; y2: number; w?: number; c?: string }) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={w} />
);

// HTML 로 놓는 낱말(폭이 글자마다 달라 SVG 로는 화살표를 붙일 수 없는 줄). 기준선 y 에 앉힌다.
// 기준선 위치는 Chromium 실측(line-height 1): Archivo 계열 0.83em.
function Run({ x, y, f, children }: { x: number; y: number; f: number; children: ReactNode }) {
  const style = { left: `calc(${x} * var(--u))`, top: `calc(${y - 0.83 * f} * var(--u))`, fontSize: `calc(${f} * var(--u))` } as CSSProperties;
  return (
    <div className="ws-run" style={style}>
      {children}
    </div>
  );
}

// ── A · 띠형 ─────────────────────────────────────────────
function MastStrip({ m }: { m: Mast }) {
  return (
    <div className="ws-mast" style={{ height: `calc(84 * var(--u))` }}>
      <svg viewBox="0 0 905 84" className="ws-svg">
        <T x={0} y={30} f={20} font="heavy">parah maths</T>
        <Phone x={0} y={50} f={11} />
        <L x1={192} y1={8} x2={192} y2={76} />
        <T x={212} y={20} f={11} font="med" fill="var(--ws-wood)">{m.lead.replace(/\|/g, " ")}</T>
        <T x={212} y={72} f={7.5}>{m.stanza.replace(/\|/g, " ")}</T>
        {[8, 42, 76].map((y) => <L key={y} x1={585} y1={y} x2={905 + BLEED} y2={y} />)}
        <L x1={745} y1={8} x2={745} y2={76} />
        <T x={590} y={20} f={7.5} fill="var(--ws-line)">category</T>
        <T x={590} y={36} f={12} font="kr">{m.category}</T>
        <T x={750} y={20} f={7.5} fill="var(--ws-line)">name</T>
        <T x={750} y={36} f={12} font="kr">{m.name ?? ""}</T>
        <T x={590} y={54} f={7.5} fill="var(--ws-line)">note</T>
        <T x={590} y={70} f={12} font="kr">{m.note}</T>
        <T x={750} y={54} f={7.5} fill="var(--ws-line)">date</T>
        <T x={750} y={70} f={12} font="kr">{dateText(m.date)}</T>
      </svg>
      <Run x={212} y={52} f={32}>
        <span className="ws-heavy" style={{ color: "var(--ws-ink)" }}>{m.word_a}</span>
        <svg className="ws-arrow" viewBox="0 0 38 18" style={{ width: `calc(38 * var(--u))`, height: `calc(18 * var(--u))`, marginLeft: `calc(8 * var(--u))` }}>
          <line x1={0} y1={7} x2={24} y2={7} stroke="var(--ws-ink)" strokeWidth={2} />
          <path d="M23 3.5 L30 7 L23 10.5 Z" fill="var(--ws-ink)" />
        </svg>
        <span className="ws-heavy" style={{ color: "var(--ws-moss)" }}>{m.word_b}</span>
      </Run>
    </div>
  );
}

// ── E · 기출 머리 v5 — 원래 파라수학 시험지(parah-header.tex) 좌표 그대로 ──────
// tikz 의 y(아래로 음수)를 SVG 의 y(아래로 양수)로 뒤집었다. 가로 905 단위 = 본문 폭 176mm.
// 낱말이 자리 한계를 넘으면 글자를 줄인다(원본은 문장을 줄이라 하지만, 화면에서 바로 고칠 수 있게 넘치지만 않게).
const fit = (text: string, size: number, limit: number, em: number) => Math.min(size, limit / Math.max(1, text.length * em));

function MastExam({ m }: { m: Mast }) {
  const [sa = "", sb = ""] = m.stanza.split("||");
  const [la = "", lb = ""] = m.lead.split("|").map((t) => t.trim());
  const sizeA = fit(m.word_a, 60, 470, 0.66);
  const sizeB = fit(m.word_b, 50, 232, 0.66);
  const leadA = fit(la, 30, 236, 0.6);
  const leadB = fit(lb, 19, 236, 0.55);
  const rows: [number, number, string, string, number][] = [
    [123, 0, "date", dateText(m.date), 16.5],
    [151, 0, "category", m.category, 16.5],
    [177, 0, "title", m.title, 16.5],
  ];
  return (
    <div className="ws-mast" style={{ height: `calc(231 * var(--u))` }}>
      <svg viewBox="0 12 905 231" className="ws-svg">
        <T x={0} y={28} f={18} font="heavy">parah maths</T>
        <Phone x={0} y={46} f={13} />
        <T x={0} y={112} f={sizeA} font="heavy">{m.word_a}</T>
        {lines(sa).map((t, i) => <T key={i} x={0} y={130 + i * 10} f={8}>{t}</T>)}
        <T x={0} y={204} f={sizeB} font="heavy" fill="var(--ws-moss)">{m.word_b}</T>
        {lines(sb).map((t, i) => <T key={i} x={0} y={220 + i * 9.5} f={8}>{t}</T>)}
        <T x={232} y={150} f={leadA} font="heavy">{la}</T>
        <T x={232} y={173} f={leadB} font="med" fill="var(--ws-wood)">{lb}</T>
        <text x={480} y={132} fontFamily={LABEL} fontSize={9.5} fill={RED} textAnchor="middle" dominantBaseline="central" transform="rotate(-90 480 132)">
          {m.spine ?? ""}
        </text>
        <T x={510} y={88} f={66} font="heavy">parah</T>
        {[106, 132, 158, 184, 236].map((y) => <L key={y} x1={512} y1={y} x2={895} y2={y} w={0.7} />)}
        {rows.map(([y, , label, value, f]) => (
          <g key={label}>
            <T x={517} y={y} f={9.5} fill="var(--ws-line)">{label}</T>
            {value ? <T x={590} y={y} f={f} font="kr">{value}</T> : null}
          </g>
        ))}
        <T x={517} y={207} f={9.5} fill="var(--ws-line)">note</T>
        <T x={590} y={207} f={15} font="kr">{m.note}</T>
        <T x={590} y={225} f={15} font="kr">{m.name ?? ""}</T>
      </svg>
    </div>
  );
}

// ── 둘째 판(원장 12-15) — v5 와 같은 말(두 낱말·작은 글·두 줄·레드 한 줄·정보 표), 다른 짜임 ──────
//  title: 도면의 표제란처럼 머리를 첫 쪽 맨 아래 띠로. 문제가 종이 맨 위에서 시작한다.
//  cell : 머리가 2단 격자의 한 칸(왼쪽 단 첫 칸). 첫 쪽은 문항 하나가 머리에 자리를 내준다.
//  axis : 2단의 가운데 축이 머리까지 올라가 머리를 반으로 가른다. 축은 머리에서 레드, 본문에서 먹.
export type Frame = "title" | "cell" | "axis";
const COL_L = 434; // 왼쪽 단 84.5mm 를 905 단위로
const AXIS = 452.5; // 단 사이 선 88mm

function Words({ m, x, y, limit, gap, a = 58, b = 48, font = "heavy" }: { m: Mast; x: number; y: number; limit: number; gap: number; a?: number; b?: number; font?: "heavy" | "med" }) {
  const [sa = "", sb = ""] = m.stanza.split("||");
  const sizeA = fit(m.word_a, a, limit, 0.66);
  const sizeB = fit(m.word_b, b, limit, 0.66);
  const k = a / 58;
  return (
    <g>
      <T x={x} y={y} f={sizeA} font={font}>{m.word_a}</T>
      {lines(sa).map((t, i) => <T key={i} x={x} y={y + 17 * k + 3 + i * 9.5} f={7.5}>{t}</T>)}
      <T x={x} y={y + gap} f={sizeB} font={font} fill="var(--ws-moss)">{m.word_b}</T>
      {lines(sb).map((t, i) => <T key={i} x={x} y={y + gap + 16 * k + 3 + i * 9.5} f={7.5}>{t}</T>)}
    </g>
  );
}

function InfoRows({ m, x, y, w, step, size = 12 }: { m: Mast; x: number; y: number; w: number; step: number; size?: number }) {
  const rows: [string, string][] = [["date", dateText(m.date)], ["category", m.category], ["title", m.title], ["note", [m.note, m.name].filter(Boolean).join("  ·  ")]];
  return (
    <g>
      {[0, 1, 2, 3, 4].map((i) => <L key={i} x1={x} y1={y + i * step} x2={x + w} y2={y + i * step} w={0.6} />)}
      {rows.map(([lab, val], i) => (
        <g key={lab}>
          <T x={x + 4} y={y + i * step + step * 0.66} f={7.5} fill="var(--ws-line)">{lab}</T>
          {val ? <T x={x + 62} y={y + i * step + step * 0.68} f={size} font="kr">{val}</T> : null}
        </g>
      ))}
    </g>
  );
}

// 표제란: 첫 쪽 맨 아래 40mm. 위 선이 기초선(왼쪽 여백 레드), 칸은 가는 세로선으로 나눈다.
function MastTitle({ m }: { m: Mast }) {
  const [la = "", lb = ""] = m.lead.split("|").map((t) => t.trim());
  return (
    <div className="ws-titleblock">
      <div className="ws-xbleed" />
      <svg viewBox="0 0 905 196" className="ws-svg" style={{ top: "auto", bottom: 0, height: "calc(196 * var(--u))" }}>
        <Words m={m} x={0} y={58} limit={300} gap={78} />
        <L x1={318} y1={8} x2={318} y2={190} w={0.6} />
        <T x={334} y={40} f={fit(la, 22, 200, 0.6)} font="heavy">{la}</T>
        <T x={334} y={62} f={fit(lb, 13, 200, 0.55)} font="med" fill="var(--ws-wood)">{lb}</T>
        <T x={334} y={160} f={15} font="heavy">parah maths</T>
        <Phone x={334} y={178} f={10} />
        <L x1={548} y1={8} x2={548} y2={190} w={0.6} />
        <text x={564} y={99} fontFamily={LABEL} fontSize={8.5} fill={RED} textAnchor="middle" dominantBaseline="central" transform="rotate(-90 564 99)">{m.spine ?? ""}</text>
        <L x1={580} y1={8} x2={580} y2={190} w={0.6} />
        <T x={596} y={46} f={40} font="heavy">parah</T>
        <InfoRows m={m} x={596} y={62} w={309} step={32} size={11} />
      </svg>
    </div>
  );
}

// 한 칸: 왼쪽 단 위쪽이 머리. 원장 12-15 '머리 공간이 두껍다' → 글자 무게는 그대로, 칸 높이를 50mm 로.
// 왼쪽: 두 낱말과 작은 글. 오른쪽: 두 줄과 정보 표(라벨 위, 값 아래). 레드 한 줄은 칸의 오른쪽 끝, 단 사이 선 곁.
// 첫 쪽도 문항 여섯: 왼쪽 단은 머리 아래 세 칸이 조금 낮고, 오른쪽 단은 평소 높이.
function MastCell({ m, light = false }: { m: Mast; light?: boolean }) {
  const [la = "", lb = ""] = m.lead.split("|").map((t) => t.trim());
  const rows: [string, string][] = [["date", dateText(m.date)], ["category", m.category], ["title", m.title], ["note", [m.note, m.name].filter(Boolean).join(" · ")]];
  const X = 262;
  const W = 150;
  return (
    <div className="ws-mastcell">
      <svg viewBox="0 0 434 257" className="ws-svg">
        <T x={0} y={18} f={15} font="heavy">parah maths</T>
        <Phone x={0} y={33} f={10} />
        <Words m={m} x={0} y={92} limit={250} gap={78} a={56} b={46} font={light ? "med" : "heavy"} />
        <T x={X} y={18} f={fit(la, 15, W, 0.6)} font="heavy">{la}</T>
        <T x={X} y={33} f={fit(lb, 10.5, W, 0.55)} font="med" fill="var(--ws-wood)">{lb}</T>
        {rows.map(([lab, val], i) => (
          <g key={lab}>
            <L x1={X} y1={48 + i * 46} x2={X + W} y2={48 + i * 46} w={0.6} />
            <T x={X} y={62 + i * 46} f={7} fill="var(--ws-line)">{lab}</T>
            {val ? <T x={X} y={80 + i * 46} f={fit(val, 11, W, 0.95)} font="kr">{val}</T> : null}
          </g>
        ))}
        <text x={426} y={128} fontFamily={LABEL} fontSize={8.5} fill={RED} textAnchor="middle" dominantBaseline="central" transform="rotate(-90 426 128)">{m.spine ?? ""}</text>
      </svg>
      <div className="ws-cellrule" />
    </div>
  );
}

// 중심축: 머리 높이는 v5 와 같고, 왼쪽 단 위에 낱말, 오른쪽 단 위에 두 줄과 표. 축은 종이 위 끝에서 기초선까지 레드.
function MastAxis({ m }: { m: Mast }) {
  const [la = "", lb = ""] = m.lead.split("|").map((t) => t.trim());
  const top = 12 - ((11 / 176) * 905 + 12) + 12;
  return (
    <div className="ws-mast" style={{ height: `calc(231 * var(--u))` }}>
      <svg viewBox="0 12 905 231" className="ws-svg">
        <T x={0} y={28} f={18} font="heavy">parah maths</T>
        <Phone x={0} y={46} f={13} />
        <Words m={m} x={0} y={112} limit={COL_L - 20} gap={92} />
        <L x1={AXIS} y1={top} x2={AXIS} y2={243} w={1.2} c={RED} />
        <text x={AXIS + 12} y={58} fontFamily={LABEL} fontSize={8.5} fill={RED} dominantBaseline="central" transform={`rotate(90 ${AXIS + 12} 58)`}>{m.spine ?? ""}</text>
        <T x={AXIS + 34} y={46} f={fit(la, 26, 405, 0.6)} font="heavy">{la}</T>
        <T x={AXIS + 34} y={70} f={fit(lb, 16, 405, 0.55)} font="med" fill="var(--ws-wood)">{lb}</T>
        <T x={AXIS + 34} y={128} f={44} font="heavy">parah</T>
        <InfoRows m={m} x={AXIS + 34} y={140} w={905 - AXIS - 34} step={24} size={11.5} />
      </svg>
    </div>
  );
}

// 기출형 둘째 쪽부터: "N 수학" + 종이 끝까지 닿는 선
function ExamHeading({ n }: { n: number }) {
  return (
    <div className="ws-xhead">
      <b>{n} 수학</b>
      <div className="ws-xrule" />
    </div>
  );
}

function ExamFoot({ n, total }: { n: number; total: number }) {
  return (
    <div className="ws-xfoot">
      <span>parah maths</span>
      <b>
        {n}/{total}
      </b>
    </div>
  );
}

// ── B · 왼쪽 기둥(서술형) — 종이 좌표 mm ──────────────────────
function MastSidebar({ m }: { m: Mast }) {
  const f = (pt: number) => pt * PT;
  const rows: [string, string][] = [["category", m.category], ["title", m.title], ["note", m.note], ["name", m.name ?? ""], ["date", dateText(m.date)]];
  const lead = lines(m.lead);
  return (
    <svg className="ws-page-svg" viewBox="0 0 210 297">
      <rect x={12} y={12} width={42} height={271} fill="var(--ws-tint)" />
      <T x={16} y={27} f={f(30)} font="heavy">parah</T>
      <T x={16.6} y={33.5} f={f(14)} font="heavy">maths</T>
      <text x={16.6} y={40} fontSize={f(7.5)} fontFamily={LABEL}>
        <tspan fill="var(--ws-steel)">{PHONE_A}</tspan>
        <tspan fill="var(--ws-ink)" fontFamily={HEAVY} dx={f(2)}>{PHONE_B}</tspan>
      </text>
      {rows.map(([lab, val], i) => (
        <g key={lab}>
          <L x1={16} y1={46 + i * 12.5} x2={50} y2={46 + i * 12.5} w={0.18} />
          <T x={16} y={50 + i * 12.5} f={f(6.5)} fill="var(--ws-steel)">{lab}</T>
          <T x={16} y={55.5 + i * 12.5} f={f(9)} font="kr">{val}</T>
        </g>
      ))}
      <L x1={16} y1={108.5} x2={50} y2={108.5} w={0.18} />
      {lines(m.stanza).map((t, i) => <T key={i} x={16} y={117 + i * 3.3} f={f(6.2)}>{t}</T>)}
      {lead.map((t, i) => <T key={i} x={16} y={134 + i * 4.5} f={f(7.6)} font="med" fill="var(--ws-wood)">{t}</T>)}
      <T x={0} y={0} f={f(50)} font="heavy" transform="translate(49 276) rotate(-90)">{m.word_a}</T>
      <T x={0} y={0} f={f(24)} font="heavy" fill="var(--ws-moss)" transform="translate(27 276) rotate(-90)">{m.word_b}</T>
    </svg>
  );
}

// ── C · 거대 낱말(연산형) ─────────────────────────────────────
function MastGiant({ m }: { m: Mast }) {
  const fields: [number, string, string][] = [[0, "category", m.category], [250, "title", m.title], [470, "note", m.note], [660, "name", m.name ?? ""]];
  return (
    <div className="ws-mast" style={{ height: `calc(184 * var(--u))` }}>
      <svg viewBox="0 0 905 184" className="ws-svg">
        <T x={0} y={18} f={14} font="heavy">parah maths</T>
        <Phone x={905} y={18} f={10} anchor="end" />
        <L x1={0} y1={27} x2={905} y2={27} w={0.8} c="var(--ws-ink)" />
        <T x={-4} y={128} f={124} font="heavy">{m.word_a}</T>
        <T x={700} y={60} f={13} font="med" fill="var(--ws-wood)">{m.lead.replace(/\|/g, " ")}</T>
        {lines(m.stanza).map((t, i) => <T key={i} x={700} y={80 + i * 10} f={7.5}>{t}</T>)}
        <T x={700} y={128} f={27} font="heavy" fill="var(--ws-moss)">{m.word_b}</T>
        <L x1={0} y1={142} x2={905} y2={142} />
        {fields.map(([x, lab, val]) => (
          <g key={lab}>
            <T x={x} y={155} f={7.5} fill="var(--ws-line)">{lab}</T>
            <T x={x} y={174} f={12} font="kr">{val}</T>
          </g>
        ))}
        {m.date ? <T x={905} y={44} f={9} anchor="end" fill="var(--ws-steel)">{dateText(m.date)}</T> : null}
        <T x={800} y={155} f={7.5} fill="var(--ws-line)">score</T>
        <T x={838} y={174} f={12} font="kr">{`/ ${m.total ?? ""}`}</T>
        {[240, 460, 650, 790].map((x) => <L key={x} x1={x} y1={142} x2={x} y2={160} />)}
      </svg>
    </div>
  );
}

// ── D · 계단(리빌드) ─────────────────────────────────────────
function MastLadder({ m }: { m: Mast }) {
  const [sa, sb = ""] = m.stanza.split("||");
  const lead = lines(m.lead);
  const rows: [string, string][] = [["category", m.category], ["title", m.title], ["note", m.note], ["name", m.name ?? ""]];
  return (
    <div className="ws-mast" style={{ height: `calc(206 * var(--u))` }}>
      <svg viewBox="0 0 905 206" className="ws-svg">
        <T x={0} y={24} f={17} font="heavy">parah maths</T>
        <Phone x={0} y={41} f={11} />
        <T x={0} y={98} f={44} font="heavy">{m.word_a}</T>
        {lines(sa).map((t, i) => <T key={i} x={2} y={114 + i * 9.5} f={7.5}>{t}</T>)}
        <T x={0} y={170} f={38} font="heavy" fill="var(--ws-moss)">{m.word_b}</T>
        {lines(sb).map((t, i) => <T key={i} x={2} y={186 + i * 9.5} f={7.5}>{t}</T>)}
        {lead[0] && <T x={318} y={36} f={21} font="heavy">{lead[0]}</T>}
        {lead[1] && <T x={318} y={56} f={14} font="med" fill="var(--ws-wood)">{lead[1]}</T>}
        <polyline points="318,190 372,190 372,150 426,150 426,110 480,110 480,74 530,74" fill="none" stroke="var(--ws-brass)" strokeWidth={3} strokeLinejoin="miter" />
        <circle cx={318} cy={190} r={3.2} fill="var(--ws-ink)" />
        <T x={310} y={202} f={7} font="med">ORIGIN</T>
        {[[345, 190, 0], [399, 150, 1], [453, 110, 2]].map(([x, y, n]) => (
          <T key={n} x={x} y={y - 6.5} f={11} font="heavy" fill="var(--ws-moss)" anchor="middle">
            {n}
          </T>
        ))}
        {m.spine ? (
          <text x={553} y={110} fontFamily={LABEL} fontSize={8.5} fill={RED} textAnchor="middle" dominantBaseline="central" transform="rotate(-90 553 110)">
            {m.spine}
          </text>
        ) : null}
        {[72, 106, 140, 174, 204].map((y) => <L key={y} x1={575} y1={y} x2={905 + BLEED} y2={y} />)}
        {rows.map(([lab, val], i) => (
          <g key={lab}>
            <T x={580} y={94 + i * 34} f={8.5} fill="var(--ws-line)">{lab}</T>
            <T x={650} y={94 + i * 34} f={13} font="kr">{val}</T>
          </g>
        ))}
        {m.date ? (
          <>
            <T x={790} y={196} f={8.5} fill="var(--ws-line)">date</T>
            <T x={826} y={196} f={13} font="kr">{dateText(m.date)}</T>
          </>
        ) : null}
      </svg>
    </div>
  );
}

// ── 문항 ─────────────────────────────────────────────────
function Choices({ raw }: { raw: string }) {
  const list = splitChoices(raw);
  if (list.length === 0) return null;
  const longest = Math.max(...list.map((c) => c.replace(/\$|\\[a-z]+|[{}]/g, "").length));
  const cols = longest > 26 ? 1 : longest > 12 ? 2 : 3;
  return (
    <div className="ws-ch" data-cols={cols}>
      {list.map((c, i) => (
        <span key={i}>
          {"①②③④⑤"[i]} <span dangerouslySetInnerHTML={{ __html: mathText(c) }} />
        </span>
      ))}
    </div>
  );
}

function Q({ no, it, showPoints = true, exam = false }: { no: number; it: SheetItem; showPoints?: boolean; exam?: boolean }) {
  const pts = showPoints && it.points ? ` [${it.points}점]` : "";
  // 기출형은 시험지처럼 굵은 "1." — 매달지 않고 본문 앞에 붙인다
  const num = <span className="ws-no">{exam ? `${no}.` : String(no).padStart(2, "0")}</span>;
  return (
    <div className="ws-q">
      {it.body ? (
        <div className="ws-body">
          {num}
          <span dangerouslySetInnerHTML={{ __html: mathText(it.body) + pts }} />
        </div>
      ) : (
        <div className="ws-body ws-ref">
          {num}
          {it.ref ?? "교재"}
          <small>교재에서 이 번호를 풉니다</small>
        </div>
      )}
      {it.body && it.choices ? <Choices raw={it.choices} /> : null}
    </div>
  );
}

function StepTag({ it, no }: { it: SheetItem; no: number }) {
  if (it.step === null || it.step === undefined) {
    return (
      <div className="ws-tag">
        <b className="ws-tag-o">ORIGIN</b>
        <span>틀린 문항</span>
        <i>{it.origin ?? ""}</i>
      </div>
    );
  }
  return (
    <div className="ws-tag" data-n={no}>
      <b className="ws-tag-s">STEP {it.step}</b>
      <span>{STEP_TAG[it.step] ?? ""}</span>
      <i>{STEP_NOTE[it.step] ?? ""}</i>
    </div>
  );
}

function Foot({ n }: { n: number }) {
  return (
    <div className="ws-foot">
      <span>parah maths</span>
      <b>{n}</b>
    </div>
  );
}

// 맨 뒷면의 말씀(12-14 확정): 짝수 쪽으로 끝나면 마지막 쪽 맨 아래, 홀수 쪽으로 끝나면 빈 쪽을 덧붙여 그 맨 아래.
// 쪽번호 바로 위, 본문 영역 밖. 등잔 겨자 약 5.2pt, 구절과 출처를 한 줄 한 색으로. 해설지에는 넣지 않는다.
function Verse({ line }: { line: string }) {
  return <p className="ws-verse">{line}</p>;
}

function pagesOf(items: SheetItem[], form: Form, split?: Split | null) {
  if (form !== "rebuild") return paginate(items, form, split);
  // 리빌드는 계단 하나가 한 쪽에서 시작한다
  const groups = new Map<string, SheetItem[]>();
  for (const it of items) {
    const k = it.group ?? "";
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const out: { columns: SheetItem[][]; first: number }[] = [];
  let n = 0;
  for (const g of groups.values()) {
    for (const p of paginate(g, form)) out.push({ columns: p.columns, first: n + p.first });
    n += g.length;
  }
  return out;
}

// 한 칸: 첫 쪽 왼쪽 단 위에 머리, 그 아래 문항들. 첫 쪽도 평소와 같은 문항 수, 둘째 쪽부터는 평소대로.
function pagesCell(items: SheetItem[], split?: Split | null) {
  const per = split === 4 ? 4 : 6;
  const rows = per / 2;
  const firstN = per;
  const head = items.slice(0, firstN);
  const out: { columns: SheetItem[][]; first: number }[] = [{ columns: [head.slice(0, rows), head.slice(rows)], first: 1 }];
  for (const p of paginate(items.slice(firstN), "basic", split)) out.push({ columns: p.columns, first: firstN + p.first });
  return out;
}

export default function Sheet({ form, paletteId, mast, items, split, head, verse, frame = "cell", inkOnly = false, light = false }: { form: Form; paletteId: string; mast: Mast; items: SheetItem[]; split?: Split | null; head?: Head | null; verse?: number | null; frame?: Frame; inkOnly?: boolean; light?: boolean }) {
  // 둘째 판(color): v5 와 같은 종이 규격에 짜임만 다르다. 색은 팔레트가 맡는다(둘째 낱말·두 줄의 둘째 줄·번호).
  const alt = form === "basic" && head === "color" ? frame : null;
  const exam = form === "basic" && (head === "exam" || !!alt);
  const pal = palette(paletteId);
  const pages = alt === "cell" ? pagesCell(items, split) : pagesOf(items.length ? items : [], form, split);
  // 기출 머리는 먹과 정석 레드만(원장 12-15): 둘째 낱말·가운데 둘째 줄·괘선도 먹, 괘선·라벨은 먹의 옅은 농도.
  // 레드는 세로 한 줄과 기초선 왼쪽 여백에만. 팔레트를 골라도 기출 머리에는 색이 들어가지 않는다.
  const vars = { ...paletteVars(pal), ...(exam && (!alt || inkOnly) ? EXAM_INK : {}) } as CSSProperties;
  const { cols } = FORMS[form];
  const shownPages = pages.length ? pages : [{ columns: [[]], first: 1 }];
  const vline = verseLine(verse);
  const blank = !!vline && shownPages.length % 2 === 1;
  return (
    <div className="ws" data-form={form} data-split={form === "basic" && split === 4 ? 4 : undefined} data-head={exam ? "exam" : undefined} data-frame={alt ?? undefined} style={vars}>
      {shownPages.map((p, pi, all) => {
        let no = p.first;
        return (
          <section className="ws-page" key={pi}>
            {form === "essay" ? <MastSidebar m={mast} /> : null}
            <div className="ws-text">
              {form === "basic" && !exam && <MastStrip m={mast} />}
              {exam && (pi === 0 ? (alt === "axis" ? <MastAxis m={mast} /> : alt ? null : <MastExam m={mast} />) : <ExamHeading n={pi + 1} />)}
              {exam && pi === 0 && (!alt || alt === "axis") && <div className="ws-xbleed" />}
              {form === "drill" && <MastGiant m={mast} />}
              {form === "rebuild" && <MastLadder m={mast} />}
              {((form === "basic" && !exam) || form === "rebuild") && <div className="ws-bleed" />}
              <div className="ws-grid" data-cols={cols}>
                {p.columns.map((col, ci) => (
                  <div className="ws-col" key={ci}>
                    {alt === "cell" && pi === 0 && ci === 0 ? <MastCell m={mast} light={light} /> : null}
                    {col.map((it, k) => {
                      const n = no++;
                      return (
                        <div className="ws-cell" key={k}>
                          {form === "rebuild" && <StepTag it={it} no={n} />}
                          <Q no={n} it={it} showPoints={form !== "essay"} exam={exam} />
                          {form === "essay" && (
                            <>
                              <div className="ws-dots" />
                              <div className="ws-score">/ {it.points ?? ""}점</div>
                            </>
                          )}
                          {form === "drill" && <div className="ws-ans">답</div>}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            {alt === "title" && pi === 0 ? <MastTitle m={mast} /> : null}
            {vline && !blank && pi === all.length - 1 ? <Verse line={vline} /> : null}
            {exam ? <ExamFoot n={pi + 1} total={all.length} /> : <Foot n={pi + 1} />}
          </section>
        );
      })}
      {blank ? (
        <section className="ws-page ws-page-verse">
          <Verse line={vline} />
        </section>
      ) : null}
    </div>
  );
}
