"use client";

import { useMemo, useState } from "react";
import { spineName, spineTone } from "@/lib/platform/bookSpine";
import IssueForm, { type Holder, type IssueBook, type Klass } from "./IssueForm";

// 교재 서가(원장 12-17, 매쓰플랫 교재 화면처럼): 왼쪽 목록 대신 책 표지를 한 면에 늘어놓고,
// 학교급 → 출처 → 과정 차례로 거른다. 책 아래 단추 하나로 출제 창을 연다.
// 단추 글자: 아무도 없으면 '출제하기', 있으면 '최라임 외 2명'(누가 가졌는지가 곧 출제 현황).
export type ShelfBook = {
  id: string; title: string; subject: string; part: string;
  kind: "market" | "own"; layer: string | null; school: "중" | "고" | null;
  items: number; holders: Holder[];
};

const SCHOOLS = [{ k: "", label: "전체" }, { k: "중", label: "중등" }, { k: "고", label: "고등" }] as const;
const LAYER_NOTE: Record<string, string> = { OPUS: "심화", ELICIT: "엑기스", RADIX: "기초·표준" };
const SOURCES = [{ k: "", label: "전체" }, { k: "own", label: "자체교재" }, { k: "market", label: "시중교재" }] as const;

export default function Shelf({ books, courses, classes, names, init }: {
  books: ShelfBook[];
  courses: string[];
  classes: Klass[];
  names: Record<string, string>;
  init: { school: string; src: string; course: string; q: string };
}) {
  const [school, setSchool] = useState(init.school);
  const [src, setSrc] = useState(init.src);
  const [course, setCourse] = useState(init.course);
  const [q, setQ] = useState(init.q);
  const [openId, setOpenId] = useState<string | null>(null);
  // 출제·출제 취소 뒤 서버가 새 서가를 보내면 창을 닫는다(흐름 표시는 위 알림 줄이 맡는다)
  const [seen, setSeen] = useState(books);
  if (seen !== books) {
    setSeen(books);
    setOpenId(null);
  }

  const inSchool = (b: ShelfBook) => !school || b.school === school;
  const inSrc = (b: ShelfBook) => !src || b.kind === src;
  const inQ = (b: ShelfBook) => !q.trim() || `${b.title} ${spineName(b.title)} ${b.subject}`.toLowerCase().includes(q.trim().toLowerCase());
  // 과정 칩은 앞 두 거르기를 지난 책이 있는 과정만
  const courseChips = courses.filter((c) => books.some((b) => b.subject === c && inSchool(b) && inSrc(b)));
  const curCourse = courseChips.includes(course) ? course : "";
  const shown = books.filter((b) => inSchool(b) && inSrc(b) && inQ(b) && (!curCourse || b.subject === curCourse));
  const groups = courseChips
    .filter((c) => !curCourse || c === curCourse)
    .map((c) => ({ course: c, list: shown.filter((b) => b.subject === c).sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title, "ko")) }))
    .filter((g) => g.list.length);

  // 창의 폼이 돌아올 때 같은 거르기로 돌아오게
  const view = useMemo(() => {
    const p = new URLSearchParams();
    if (school) p.set("school", school);
    if (src) p.set("src", src);
    if (curCourse) p.set("course", curCourse);
    if (q.trim()) p.set("q", q.trim());
    return p.toString();
  }, [school, src, curCourse, q]);

  const who = (b: ShelfBook) => {
    const ns = b.holders.map((h) => names[h.student]).filter(Boolean).sort((x, y) => x.localeCompare(y, "ko"));
    if (!ns.length) return "";
    return ns.length === 1 ? ns[0] : `${ns[0]} 외 ${ns.length - 1}명`;
  };

  return (
    <>
      <div className="p-shf-bar">
        <div className="p-shf-seg" role="group" aria-label="학교급">
          {SCHOOLS.map((s) => <button key={s.k} type="button" aria-pressed={school === s.k} onClick={() => setSchool(s.k)}>{s.label}</button>)}
        </div>
        <div className="p-shf-seg" role="group" aria-label="출처">
          {SOURCES.map((s) => <button key={s.k} type="button" aria-pressed={src === s.k} onClick={() => setSrc(s.k)}>{s.label}</button>)}
        </div>
        <label className="p-shf-q"><span className="sr-only">교재 이름 검색</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="교재 이름" /></label>
      </div>
      {courseChips.length > 1 && (
        <div className="p-iss-chips p-shf-courses" role="group" aria-label="과정">
          <button type="button" aria-pressed={!curCourse} onClick={() => setCourse("")}>모든 과정</button>
          {courseChips.map((c) => (
            <button key={c} type="button" aria-pressed={curCourse === c} onClick={() => setCourse(c)}>
              {c}<small>{books.filter((b) => b.subject === c && inSchool(b) && inSrc(b)).length}</small>
            </button>
          ))}
        </div>
      )}

      {groups.length === 0 && (
        <div className="p-empty">
          <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>맞는 교재가 없습니다</span>
          <span className="p-note">거르기를 풀거나 다른 이름으로 찾습니다.</span>
        </div>
      )}

      <div className="p-shf-groups">
      {groups.map((g) => (
        <section key={g.course} className="p-shf-group" aria-label={g.course}>
          <h2 className="p-shf-h"><span>{g.course}</span><small>{g.list.length}권</small></h2>
          <ul className="p-shf-grid">
            {g.list.map((b) => {
              const name = spineName(b.title);
              const label = [b.kind === "own" ? "자체교재" : "시중교재", b.part && b.part !== "전권" ? b.part : ""].filter(Boolean).join(" · ");
              const w = who(b);
              return (
                <li key={b.id} className="p-shf-book">
                  <div className="p-shf-cover" data-tone={spineTone(b.title)} data-ko={/[가-힣]/.test(name) ? "" : undefined}>
                    <span className="p-shf-course">{b.subject}</span>
                    <b className="p-shf-name">{name}</b>
                    <span className="p-shf-foot">{b.kind === "own" ? `parah maths · ${LAYER_NOTE[b.layer ?? ""] ?? ""}` : b.part && b.part !== "전권" ? b.part : ""}</span>
                  </div>
                  <div className="p-shf-meta">
                    <b>{b.title}</b>
                    <span>{label ? `${label} · ` : ""}{b.items.toLocaleString()}문항</span>
                  </div>
                  <button
                    type="button"
                    className="p-shf-go"
                    data-has={w ? "" : undefined}
                    onClick={() => setOpenId(b.id)}
                  >
                    {w || "출제하기"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      </div>

      <IssueForm key={openId ?? "none"} book={issueBook(books.find((b) => b.id === openId))} classes={classes} view={view} onClose={() => setOpenId(null)} />
    </>
  );
}

function issueBook(b: ShelfBook | undefined): IssueBook | null {
  if (!b) return null;
  return { id: b.id, title: b.title, label: b.holders.length ? `가진 학생 ${b.holders.length}명` : "아직 아무도 없음", holders: b.holders };
}

// 한 과정 안에서는 자체교재(RADIX → ELICIT → OPUS)를 먼저, 그다음 시중교재. 책등 명도 순서와 같다.
function order(b: ShelfBook) {
  return (b.kind === "own" ? 0 : 10) + spineTone(b.title);
}
