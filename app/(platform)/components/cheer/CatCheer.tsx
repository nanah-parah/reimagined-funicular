"use client";

import "./cheer.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { pickCat, type CatKey, type CheerMoment } from "@/lib/platform/cheer";
import { CAT_NAME, STAFF_LINES, STUDENT_LINES, type StaffMoment } from "./lines";

// 원장님 고양이 다섯 마리가 잠깐 올라와 한 줄 응원하고 내려간다.
// 학생: 들어올 때(생일·시험기간·일요일·등원) 하루 한 번, 숙제 다 냄·오답 다시 맞힘은 따로 하루 한 번씩.
// 선생님·원장: 일을 하나 끝낸 순간(채점함 비움·출제·출결 마감)에 하루 많아야 한 번.
// 같은 날 같은 응원이 두 번 나오지 않게 이 기기에 적어 둔다(localStorage).

export const CHEER_EVENT = "parah:cheer";
export type CheerDetail = { moment: CheerMoment | StaffMoment; note?: string };

// 어디서든 부른다: cheer("done")
export function cheer(moment: CheerDetail["moment"], note = "") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<CheerDetail>(CHEER_EVENT, { detail: { moment, note } }));
}

const STAFF = new Set(["grade", "issue", "attend"]);
const ENTER = new Set(["come", "sun", "exam", "bday"]);
const STAY: Record<string, number> = { aki: 4700, dongki: 4300, lucky: 4500, roll: 5300, zenki: 4700, jaki: 4900 };
const COOKIE = "p_cheer";

const kstDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
// 하루 한 번: 학생은 들어올 때 · 숙제 · 오답 세 칸, 선생님은 한 칸
const slotOf = (m: string) => (STAFF.has(m) ? "staff" : ENTER.has(m) ? "enter" : m);

function take(userId: string, slot: string): boolean {
  try {
    const key = `parah-cheer:${userId}`;
    const day = kstDay();
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}") as { day?: string; used?: string[] };
    const used = saved.day === day ? saved.used ?? [] : [];
    if (used.includes(slot)) return false;
    localStorage.setItem(key, JSON.stringify({ day, used: [...used, slot] }));
    return true;
  } catch {
    return true; // 저장할 수 없는 브라우저면 그냥 보여 준다
  }
}

function readCookie(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)p_cheer=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

type Shown = { k: CatKey; line: string; who: string; cls: string };

export default function CatCheer({ userId, desk = false }: { userId: string; desk?: boolean }) {
  const [svg, setSvg] = useState<Record<CatKey, string> | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const path = usePathname();

  const play = useCallback(
    async ({ moment, note = "" }: CheerDetail) => {
      const staff = STAFF.has(moment);
      if (staff !== desk) return; // 학생 화면엔 학생 응원만, 선생님 화면엔 선생님 응원만
      if (!take(userId, slotOf(moment))) return;
      const art = svg ?? (await import("./cats")).CAT_SVG;
      if (!svg) setSvg(art);
      let last: string | null = null;
      try { last = localStorage.getItem(`parah-cheer-last:${userId}`); } catch {}
      const k = pickCat(last, Math.random());
      try { localStorage.setItem(`parah-cheer-last:${userId}`, k); } catch {}
      const line = staff ? STAFF_LINES[k][moment as StaffMoment] : STUDENT_LINES[k][moment as CheerMoment];
      const roll = k === "lucky" && (moment === "fix" || moment === "bday");
      const b = roll ? "roll" : k;
      clearTimeout(timer.current);
      setOpen(false);
      setShown({ k, line, who: note ? `${CAT_NAME[k]} · ${note}` : CAT_NAME[k], cls: `b-${b}${k === "jaki" ? " jaki" : ""}` });
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
      timer.current = setTimeout(() => setOpen(false), STAY[b] ?? 4500);
    },
    [desk, svg, userId]
  );

  useEffect(() => {
    const on = (e: Event) => void play((e as CustomEvent<CheerDetail>).detail);
    window.addEventListener(CHEER_EVENT, on);
    return () => window.removeEventListener(CHEER_EVENT, on);
  }, [play]);

  // 선생님 화면: 서버가 일을 끝낸 순간에 남긴 쪽지(쿠키)를 읽고 지운다
  useEffect(() => {
    if (!desk) return;
    const check = () => {
      const m = readCookie();
      if (!m) return;
      document.cookie = `${COOKIE}=; Max-Age=0; path=/`;
      if (STAFF.has(m)) void play({ moment: m as StaffMoment });
    };
    check();
    const id = setInterval(check, 1500);
    return () => clearInterval(id);
  }, [desk, path, play]);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!shown || !svg) return null;
  return (
    <div className={`p-cheer${desk ? " desk" : ""} ${shown.cls}${open ? " show" : ""}`} aria-live="polite">
      <div className="pc-cat" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg[shown.k] }} />
      <div className="pc-paws" aria-hidden="true"><i /><i /></div>
      <button type="button" className="pc-face" title="누르면 닫힙니다" onClick={() => setOpen(false)}>
        <p>{shown.line}</p>
        <small>{shown.who}</small>
      </button>
    </div>
  );
}

// 학생 오늘 화면: 들어올 때 응원 하나를 띄운다(서버가 고른 것)
export function CheerOnEnter({ moment, note = "" }: { moment: CheerMoment; note?: string }) {
  useEffect(() => {
    const id = setTimeout(() => cheer(moment, note), 900);
    return () => clearTimeout(id);
  }, [moment, note]);
  return null;
}
