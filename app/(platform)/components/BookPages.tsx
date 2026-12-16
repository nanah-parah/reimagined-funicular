"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createWorksheetAction } from "@/app/(platform)/d/worksheets/actions";
import { pageHomeworkAction } from "@/app/(platform)/d/students/actions";
import { DlgHead } from "./markParts";

// 학생 › 교재 › 한 권 — 매쓰플랫 교재 화면의 흐름(원장 12-16 녹화).
// 왼쪽 쪽 목록(단원마다) · 오른쪽 그 쪽의 문항과 채점. 위 단추 둘:
//   문제별 오답학습지: 문항에 체크 → 문제 선택 완료 → 만들기 창
//   쪽별 오답학습지:   쪽에 체크 → 아래 띠(오답학습지 만들기 · 숙제 내기)
// 만들기 창은 「바로 만들기」(이 학생에게 바로 출제)와 「편집 후 만들기」(학습지 만들기 화면) 둘.

export type BpItem = { seq: string; no: string; code: string; name: string; ans: string; v: "o" | "x" | "p" | "" };
export type BpPage = { key: string; label: string; unit: string; page: number | null; items: BpItem[] };

const WAYS = [
  { key: "twin", label: "쌍둥이", sub: "A → A′" },
  { key: "both", label: "그대로 + 쌍둥이", sub: "A → A, A′" },
  { key: "same", label: "틀린 문제 그대로", sub: "A → A" },
] as const;
type Way = (typeof WAYS)[number]["key"];
const STEPS = ["숫자", "경계", "뒤집기", "결합"];

const pagesLabel = (ps: BpPage[]) => {
  const nums = ps.map((p) => p.page).filter((n): n is number => n !== null).sort((a, b) => a - b);
  if (nums.length !== ps.length) return ps.map((p) => p.label).join(" · ");
  const runs: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    runs.push(i === j ? `${nums[i]}` : `${nums[i]}~${nums[j]}`);
    i = j;
  }
  return `${runs.join("·")}쪽`;
};

export default function BookPages({
  issueId, title, market, base, s, pages, steps, today,
}: {
  issueId: string; title: string; market: boolean; base: "/d" | "/t"; s: string;
  pages: BpPage[]; steps: number[]; today: string;
}) {
  const [mode, setMode] = useState<"browse" | "items">("browse");
  const [cur, setCur] = useState(() => {
    // 처음 열 때: 아직 채점이 끝나지 않은 첫 쪽, 없으면 첫 쪽
    const i = pages.findIndex((p) => p.items.some((x) => x.v === "" || x.v === "p"));
    return Math.max(0, i);
  });
  const [pickedPages, setPickedPages] = useState<Set<string>>(new Set());
  const [pickedItems, setPickedItems] = useState<Set<string>>(new Set());
  const [dlg, setDlg] = useState<"wrong" | "hw" | null>(null);
  const [way, setWay] = useState<Way>("twin");
  const [stepOn, setStepOn] = useState<number[]>(() => [0, 1].filter((n) => steps.includes(n)).length ? [0, 1].filter((n) => steps.includes(n)) : steps.slice(0, 1));
  const [capOn, setCapOn] = useState(true);
  const [cap, setCap] = useState(3);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  const order = useMemo(() => pages.flatMap((p) => p.items.map((x) => x.seq)), [pages]);
  const bySeq = useMemo(() => new Map(pages.flatMap((p) => p.items.map((x) => [x.seq, x] as const))), [pages]);
  const page = pages[cur];
  const units = useMemo(() => {
    const out: { unit: string; idx: number[] }[] = [];
    pages.forEach((p, i) => {
      const last = out[out.length - 1];
      if (last && last.unit === p.unit) last.idx.push(i);
      else out.push({ unit: p.unit, idx: [i] });
    });
    return out;
  }, [pages]);

  const selPages = pages.filter((p) => pickedPages.has(p.key));
  // 오답학습지 대상: 쪽으로 고르면 그 쪽들의 틀린 문제, 문항으로 고르면 고른 문항 모두
  const targets: BpItem[] =
    dlg === "wrong" && mode === "items"
      ? order.filter((q) => pickedItems.has(q)).map((q) => bySeq.get(q)!)
      : selPages.flatMap((p) => p.items.filter((x) => x.v === "x"));
  const fromPages = mode !== "items";
  const ways = market ? WAYS.filter((w) => w.key === "twin") : WAYS;
  const wayNow: Way = market ? "twin" : way;
  const per = wayNow === "same" ? 1 : (wayNow === "both" ? 1 : 0) + stepOn.length;
  const estimate = (() => {
    const byCode = new Map<string, number>();
    for (const t of targets) byCode.set(t.code, (byCode.get(t.code) ?? 0) + per);
    return [...byCode.values()].reduce((a, n) => a + (capOn ? Math.min(cap, n) : n), 0);
  })();
  const src = `q:${issueId}:${targets.map((t) => t.seq).join(".")}`;
  const canMake = targets.length > 0 && targets.length <= 300 && (wayNow === "same" || stepOn.length > 0);
  const editHref =
    `${base}/worksheets?wrong=${encodeURIComponent(src)}&to=s:${s}&form=basic&mf=basic&way=${wayNow}` +
    (wayNow === "same" ? "" : stepOn.map((n) => `&step=${n}`).join("")) +
    `&cap=${capOn ? cap : 0}`;

  // 숙제 내기: 고른 쪽의 문항을 책 순서로 이어지는 덩어리마다 한 건
  const runs = (() => {
    const want = new Set(selPages.flatMap((p) => p.items.map((x) => x.seq)));
    const out: [string, string][] = [];
    let start = -1;
    order.forEach((q, i) => {
      if (want.has(q) && start < 0) start = i;
      if ((!want.has(q) || i === order.length - 1) && start >= 0) {
        const end = want.has(q) ? i : i - 1;
        out.push([order[start], order[end]]);
        start = -1;
      }
    });
    return out;
  })();

  const open = (k: "wrong" | "hw") => {
    setDlg(k);
    setBusy(false);
    requestAnimationFrame(() => ref.current?.showModal());
  };
  const flipPage = (k: string) =>
    setPickedPages((p) => {
      const n = new Set(p);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const flipItem = (q: string, on?: boolean) =>
    setPickedItems((p) => {
      const n = new Set(p);
      if (on ?? !n.has(q)) n.add(q);
      else n.delete(q);
      return n;
    });

  if (!page) return null;
  const answered = (p: BpPage) => p.items.filter((x) => x.v === "o" || x.v === "x").length;
  const wrongs = (p: BpPage) => p.items.filter((x) => x.v === "x").length;
  const allOnPage = page.items.every((x) => pickedItems.has(x.seq));

  return (
    <section className="p-bp" aria-label={`${title} 쪽별 보기`}>
      <div className="p-bp-top">
        {mode === "items" ? (
          <>
            <b className="p-bp-mode">문제별 오답학습지 만들기<span>{pickedItems.size}개 문제 선택</span></b>
            <button type="button" className="p-btn p-btn-line" onClick={() => { setMode("browse"); setPickedItems(new Set()); }}>취소</button>
            <button type="button" className="p-btn p-bp-go" disabled={!pickedItems.size} onClick={() => open("wrong")}>문제 선택 완료</button>
          </>
        ) : (
          <>
            <span className="p-bp-hint">쪽 체크 · 오답학습지와 숙제</span>
            <button type="button" className="p-btn p-bp-mk" onClick={() => { setMode("items"); setPickedPages(new Set()); }}>문제별 오답학습지</button>
            <button type="button" className="p-btn p-bp-mk" disabled={!pickedPages.size} onClick={() => open("wrong")} title={pickedPages.size ? undefined : "왼쪽에서 쪽을 체크합니다"}>쪽별 오답학습지</button>
          </>
        )}
      </div>

      <div className="p-bp-cols">
        <nav className="p-bp-pages" aria-label="쪽">
          {units.map((u) => (
            <div key={u.unit + u.idx[0]} className="p-bp-unit">
              {u.unit ? <span className="p-bp-unit-h">{u.unit}</span> : null}
              {u.idx.map((i) => {
                const p = pages[i];
                const w = wrongs(p);
                const a = answered(p);
                return (
                  <div key={p.key} className="p-bp-page" data-on={i === cur ? "" : undefined}>
                    {mode !== "items" ? (
                      <input type="checkbox" checked={pickedPages.has(p.key)} onChange={() => flipPage(p.key)} aria-label={`${p.label} 고르기`} />
                    ) : null}
                    <button type="button" onClick={() => setCur(i)} aria-current={i === cur ? "true" : undefined}>
                      <b>{p.label}</b>
                      <span className="p-bp-state">
                        {w ? <em>오답 {w}</em> : null}
                        <small>{a ? `${a}/${p.items.length}` : `${p.items.length}문항`}</small>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-bp-items">
          <div className="p-bp-items-h">
            <b>{page.label}</b>
            <span>{page.unit}</span>
            {mode === "items" ? (
              <span className="p-bp-quick">
                <button type="button" onClick={() => page.items.forEach((x) => flipItem(x.seq, !allOnPage))}>{allOnPage ? "이 쪽 모두 빼기" : "이 쪽 모두"}</button>
                <button type="button" disabled={!page.items.some((x) => x.v === "x")} onClick={() => page.items.filter((x) => x.v === "x").forEach((x) => flipItem(x.seq, true))}>틀린 문제만</button>
              </span>
            ) : null}
          </div>
          <ul>
            {page.items.map((x) => (
              <li key={x.seq} data-v={x.v || undefined}>
                {mode === "items" ? (
                  <input type="checkbox" checked={pickedItems.has(x.seq)} onChange={() => flipItem(x.seq)} aria-label={`${x.no} 고르기`} />
                ) : null}
                <span className="p-bp-no">{x.no}</span>
                <span className="p-bp-name">{x.name}</span>
                <span className="p-bp-ans">{x.ans}</span>
                <span className="p-bp-v" aria-label={x.v === "o" ? "정답" : x.v === "x" ? "오답" : x.v === "p" ? "채점 대기" : "아직"}>
                  {x.v === "o" ? "○" : x.v === "x" ? "✕" : x.v === "p" ? "…" : "·"}
                </span>
              </li>
            ))}
          </ul>
          <div className="p-bp-nav">
            <button type="button" className="p-btn p-btn-line" disabled={cur === 0} onClick={() => setCur(cur - 1)}>← 앞 쪽</button>
            <button type="button" className="p-btn p-btn-line" disabled={cur === pages.length - 1} onClick={() => setCur(cur + 1)}>다음 쪽 →</button>
          </div>
        </div>
      </div>

      {mode !== "items" && pickedPages.size > 0 ? (
        <div className="p-bp-bar" role="region" aria-label="고른 쪽">
          <span><b>{pagesLabel(selPages)}</b> 선택 · 틀린 문제 {selPages.reduce((a, p) => a + wrongs(p), 0)}개</span>
          <button type="button" className="p-bp-bar-b" onClick={() => open("wrong")}>오답학습지 만들기</button>
          <button type="button" className="p-bp-bar-b" onClick={() => open("hw")}>숙제 내기</button>
          <button type="button" className="p-bp-bar-x" aria-label="고른 쪽 비우기" onClick={() => setPickedPages(new Set())}>×</button>
        </div>
      ) : null}

      <dialog ref={ref} className="p-dlg p-bp-dlg" onClose={() => setDlg(null)} aria-label={dlg === "hw" ? "숙제 내기" : "오답학습지 만들기"}>
        {dlg === "wrong" ? (
          <form action={createWorksheetAction} onSubmit={() => setBusy(true)}>
            <DlgHead title={fromPages ? "쪽별 오답학습지 만들기" : "문제별 오답학습지 만들기"} close={() => ref.current?.close()} />
            {[["wrong", src], ["to", `s:${s}`], ["form", "basic"], ["origin", "unit"], ["way", wayNow], ["cap", String(capOn ? cap : 0)], ["auto", "1"], ["stay", `${base}/students?s=${s}`], ["back", `${base}/students?s=${s}&tab=books&book=${issueId}`]].map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            {wayNow !== "same" ? stepOn.map((n) => <input key={n} type="hidden" name="step" value={n} />) : null}
            <dl className="p-bp-dl">
              <dt>대상</dt>
              <dd>
                <b>{title}</b> {fromPages ? `${pagesLabel(selPages)} 틀린 문제` : "고른 문제"} <b>{targets.length}</b>개
                {fromPages && targets.length === 0 ? <small>고른 쪽에 틀린 문제가 없습니다.</small> : null}
              </dd>
              <dt>방식</dt>
              <dd className="p-bp-opts">
                {ways.map((w) => (
                  <label key={w.key}>
                    <input type="radio" name="_way" checked={wayNow === w.key} onChange={() => setWay(w.key)} />
                    <b>{w.label}</b><span>{w.sub}</span>
                  </label>
                ))}
                {market ? <small>시중교재는 문제 원문을 두지 않아 쌍둥이로만 만듭니다.</small> : null}
              </dd>
              {wayNow !== "same" ? (
                <>
                  <dt>쌍둥이</dt>
                  <dd className="p-bp-opts">
                    {[0, 1, 2, 3].map((n) => (
                      <label key={n} aria-disabled={!steps.includes(n) || undefined}>
                        <input
                          type="checkbox"
                          disabled={!steps.includes(n)}
                          checked={stepOn.includes(n)}
                          onChange={(e) => setStepOn((p) => (e.target.checked ? [...p, n].sort() : p.filter((x) => x !== n)))}
                        />
                        <b>STEP {n}</b><span>{STEPS[n]}</span>
                      </label>
                    ))}
                    <small>틀린 문제마다 고른 단계에서 하나씩. 쌍둥이가 없는 유형은 원래 문제로 넣습니다.</small>
                  </dd>
                </>
              ) : null}
              <dt>유형별</dt>
              <dd className="p-bp-cap">
                <label><input type="checkbox" checked={capOn} onChange={(e) => setCapOn(e.target.checked)} /> 최대 문제 수</label>
                <span className="p-bp-step" aria-disabled={!capOn || undefined}>
                  <button type="button" disabled={!capOn || cap <= 1} onClick={() => setCap(cap - 1)} aria-label="하나 줄이기">−</button>
                  <b>{cap}</b>
                  <button type="button" disabled={!capOn || cap >= 9} onClick={() => setCap(cap + 1)} aria-label="하나 늘리기">+</button>
                </span>
              </dd>
            </dl>
            <p className="p-bp-sum">학습지 문제 수 최대 <b>{estimate}</b>개</p>
            <div className="p-bp-dlg-foot">
              {canMake ? <Link href={editHref} className="p-btn p-btn-line">편집 후 만들기</Link> : <span className="p-btn p-btn-line" aria-disabled="true">편집 후 만들기</span>}
              <button className="p-btn p-bp-go" disabled={!canMake || busy}>바로 만들기</button>
            </div>
            <p className="p-note">바로 만들면 이 학생에게 출제되고 학습지 탭 맨 위에 놓입니다.</p>
          </form>
        ) : dlg === "hw" ? (
          <form action={pageHomeworkAction} onSubmit={() => setBusy(true)}>
            <DlgHead title="숙제 내기" close={() => ref.current?.close()} />
            <input type="hidden" name="base" value={base} />
            <input type="hidden" name="s" value={s} />
            <input type="hidden" name="book" value={issueId} />
            <input type="hidden" name="issue" value={issueId} />
            {runs.map(([a, b]) => <input key={a} type="hidden" name="run" value={`${a}-${b}`} />)}
            <dl className="p-bp-dl">
              <dt>범위</dt>
              <dd><b>{title}</b> {pagesLabel(selPages)} · {selPages.reduce((a, p) => a + p.items.length, 0)}문항</dd>
              <dt>마감</dt>
              <dd><input type="date" name="due" defaultValue={today} className="p-bp-input" /></dd>
              <dt>메모</dt>
              <dd><input name="title" defaultValue={pagesLabel(selPages)} className="p-bp-input" /></dd>
            </dl>
            <div className="p-bp-dlg-foot">
              <button type="button" className="p-btn p-btn-line" onClick={() => ref.current?.close()}>취소</button>
              <button className="p-btn p-bp-go" disabled={!runs.length || busy}>숙제 내기</button>
            </div>
          </form>
        ) : null}
      </dialog>
    </section>
  );
}
