"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { SheetItem } from "@/lib/platform/studentData";
import { MAX_TRIES, canSubmit, type ItemState } from "@/lib/platform/progress";
import { placeAnswers, placeBookAnswers, placeRebuild } from "../../actions";
import Keypad, { type PadKind } from "./Keypad";
import RangePad from "./RangePad";
import EssayPhoto from "./EssayPhoto";
import { cheer } from "../../../components/cheer/CatCheer";

// 답 종류 → 입력 방식. 객관식은 번호 버튼, 수 계열은 키패드, 식 계열은 자판.
const PAD: Record<string, PadKind> = { 수: "number", 소수: "number", 분수: "number", 근호: "root" };
const FREE = new Set(["식", "여러 답", "문장", "범위 글"]);
const RANGE = "범위";
const usesPad = (kind: string) => Boolean(PAD[kind]) || kind === RANGE;
const FREE_HINT: Record<string, string> = {
  식: "예: (x+1)(x-2)",
  "여러 답": "예: a=2, b=-3",
  문장: "행렬 예: (1 2; 3 4)",
  "범위 글": "예: x=-2 또는 x=5",
  서술형: "최종 답만",
};

const WORD: Record<ItemState, string> = { open: "·", correct: "맞음", retry: "다시", wrong: "오답", pending: "채점 대기" };

// 과제 답안지. rebuildCode 가 있으면 오답 계단의 지금 단계 한 문항을 받는다.
// bookIssueId 가 있으면 숙제 없이 출제받은 교재를 쪽마다 푼다.
// meta: 문항마다 유형 이름(줄 안에 작게)과 두 번 놓친 뒤 갈 쌍둥이 계단 주소. 교재 쪽 화면이 넘긴다.
export type RowMeta = { type?: string; rebuild?: string };

export default function AnswerSheet({ assignmentId, rebuildCode, bookIssueId, items: initial, meta }: { assignmentId?: string; rebuildCode?: string; bookIssueId?: string; items: SheetItem[]; meta?: Record<string, RowMeta> }) {
  const [items, setItems] = useState(initial);
  // 다시 볼 객관식은 칸을 비우고 지난 답에 빗금을 긋는다. 지난 답이 고른 채로 남아 제출 단추가 꺼져 있으면 멈춘 것처럼 보였다(원장 12-12).
  // 식·범위 답은 지난 답을 칸에 두어 고쳐 쓰게 한다.
  const keepLast = (i: SheetItem) => i.state === "retry" && i.answer_kind !== "객관식";
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(initial.filter(keepLast).map((i) => [i.id, i.last])));
  const [active, setActive] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [hints, setHints] = useState<Record<string, "boundary">>({});
  // 채점 중 표시는 이 화면의 상태로만 잡는다. useTransition 으로 잡으면 서버 액션 뒤 화면 다시 그리기(revalidatePath)가
  // 끝나지 않을 때 단추가 '채점하는 중'에 갇혔다(원장 12-12 올림포스 13쪽, 운영 빌드에서 절반쯤 재현).
  const [pending, setPending] = useState(false);

  const done = items.filter((i) => !canSubmit(i.state)).length;
  const ready = useMemo(
    // 지난 답과 같은 답은 다시 내지 않는다(같은 답으로 두 번째 시도가 날아가지 않게).
    () => items.filter((i) => !i.essay && canSubmit(i.state) && (values[i.id] ?? "").trim() && !(i.state === "retry" && (values[i.id] ?? "").trim() === i.last.trim())),
    [items, values]
  );
  const activeItem = items.find((i) => i.id === active);

  function set(id: string, v: string) {
    setValues((s) => ({ ...s, [id]: v }));
  }

  function nextCell(fromId: string) {
    const idx = items.findIndex((i) => i.id === fromId);
    const next = items.slice(idx + 1).find((i) => !i.essay && canSubmit(i.state) && usesPad(i.answer_kind));
    setActive(next?.id ?? null);
  }

  function place() {
    setMessage("");
    const entries = ready.map((i) => ({ itemId: i.id, value: values[i.id] }));
    setPending(true);
    void (async () => {
     try {
      const res = rebuildCode ? await placeRebuild(rebuildCode, entries) : bookIssueId ? await placeBookAnswers(bookIssueId, entries) : await placeAnswers(assignmentId ?? "", entries);
      if ("error" in res) {
        setMessage(res.error);
        return;
      }
      const by = new Map(res.placed.map((p) => [p.itemId, p.verdict]));
      setHints(Object.fromEntries(res.placed.filter((p) => p.hint).map((p) => [p.itemId, p.hint!])));
      const nextItems = items.map((i) => {
        const v = by.get(i.id);
        if (!v) return i;
        const tries = i.tries + 1;
        const state: ItemState = v === "correct" ? "correct" : v === "pending" ? "pending" : tries >= MAX_TRIES ? "wrong" : "retry";
        return { ...i, tries, state, last: values[i.id] ?? "" };
      });
      setItems(nextItems);
      // 다시 볼 문항은 칸을 비운다: 새 답을 고르면 제출 단추가 켜진다
      const again = nextItems.filter((i) => i.state === "retry" && i.answer_kind === "객관식").map((i) => i.id);
      if (again.length) setValues((s) => ({ ...s, ...Object.fromEntries(again.map((id) => [id, ""])) }));
      // 고양이 응원: 오답을 다시 맞힘(두 번째 시도 정답 · 오답 계단 정답), 과제를 다 냄
      const fixed = res.placed.some((p) => p.verdict === "correct" && (rebuildCode || items.find((i) => i.id === p.itemId)?.state === "retry"));
      const finished = !rebuildCode && items.some((i) => canSubmit(i.state)) && nextItems.every((i) => !canSubmit(i.state));
      if (finished) cheer("done");
      else if (fixed) cheer("fix");
      const right = res.placed.filter((p) => p.verdict === "correct").length;
      setMessage(rebuildCode ? (right ? "맞았습니다. 다음 단계가 열립니다." : "") : `${res.placed.length}문항을 제출했습니다. 맞음 ${right}.`);
      setActive(null);
      // 끝난 문항의 해설·오른쪽 기둥은 서버 액션의 revalidatePath 가 이 화면을 다시 그려 보낸다.
      // 여기서 router.refresh() 를 또 부르면 같은 화면을 두 번 그려 채점 뒤가 느려졌다(원장 12-12).
     } catch {
      setMessage("제출하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
     } finally {
      setPending(false);
     }
    })();
  }

  if (items.length === 0) {
    return (
      <section style={{ padding: "0 24px" }}>
        <div className="p-empty">
          <span style={{ fontWeight: 500, fontSize: 15 }}>이 과제에 놓일 문항이 아직 없습니다</span>
          <span className="p-note">선생님께 말씀해 주세요.</span>
        </div>
      </section>
    );
  }

  return (
    <>
      {!rebuildCode && (
        <div className="p-label" style={{ padding: "0 24px 8px" }}>
          끝난 문항 {done} / {items.length}
        </div>
      )}

      <section className="p-stack" style={{ padding: "0 24px" }}>
        {items.map((it) => {
          const open = canSubmit(it.state);
          const v = values[it.id] ?? (open ? "" : it.last);
          const prev = it.state === "retry" && it.answer_kind === "객관식" ? it.last.trim() : "";
          return (
            <div key={it.id} className="p-row" data-state={it.state}>
              <div className="p-row-main" data-typed={meta?.[it.id]?.type ? "" : undefined}>
                <span className="p-row-no">{it.book_no || it.seq}</span>
                {meta?.[it.id]?.type ? <span className="p-row-type">{meta[it.id].type}</span> : null}

                {it.essay ? (
                  open && assignmentId ? (
                    <EssayPhoto
                      assignmentId={assignmentId}
                      itemId={it.id}
                      label={it.book_no || it.seq}
                      onPlaced={() => setItems((list) => list.map((x) => (x.id === it.id ? { ...x, state: "pending", tries: x.tries + 1, photo: true } : x)))}
                    />
                  ) : (
                    <span className="p-cell" style={{ display: "flex", alignItems: "center" }}>
                      {it.photo ? "풀이 사진 제출함" : it.last || "·"}
                      {it.score !== null && it.steps.length > 0 && <span className="p-mono" style={{ marginLeft: "auto" }}>{it.score} / {it.steps.reduce((a, b) => a + b, 0)}</span>}
                    </span>
                  )
                ) : it.answer_kind === "객관식" ? (
                  <div className="p-choices" role="radiogroup" aria-label={`${it.book_no}번 답`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={v === String(n)}
                        data-prev={prev === String(n) ? "" : undefined}
                        title={prev === String(n) ? "지난 답" : undefined}
                        disabled={!open || prev === String(n)}
                        onClick={() => set(it.id, String(n))}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : FREE.has(it.answer_kind) || !usesPad(it.answer_kind) ? (
                  <input
                    className="p-cell"
                    value={v}
                    disabled={!open}
                    placeholder={prev ? `지난 답 ${prev}` : FREE_HINT[it.answer_kind] ?? ""}
                    aria-label={`${it.book_no}번 답`}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onFocus={() => setActive(null)}
                    onChange={(e) => set(it.id, e.target.value)}
                  />
                ) : (
                  <button
                    type="button"
                    className="p-cell"
                    aria-label={`${it.book_no}번 답 · 키패드`}
                    aria-pressed={active === it.id}
                    disabled={!open}
                    onClick={() => setActive(it.id)}
                  >
                    {v.replace(/-/g, "−") || <span className="p-muted">{prev ? `지난 답 ${prev.replace(/-/g, "−")}` : " "}</span>}
                  </button>
                )}

                <span className="p-row-verdict">{WORD[it.state]}</span>
              </div>
              {it.state === "retry" && (
                <div className="p-row-note">
                  {hints[it.id] === "boundary" ? "끝값과 모양은 맞습니다. 끝값이 들어가는지 다시 보세요." : it.answer_kind === "객관식" ? "빗금 친 지난 답 말고 새 답을 고릅니다" : "답을 고쳐 다시 제출합니다"} · 남은 시도 {MAX_TRIES - it.tries}
                </div>
              )}
              {it.state === "wrong" && (
                <div className="p-row-note">
                  {rebuildCode ? "이 단계에서 두 번 놓쳤습니다. 선생님과 함께 봅니다." : "두 번 시도했습니다. 오답 다시 풀기로 넘어갑니다."}
                  {meta?.[it.id]?.rebuild ? <> <Link className="p-row-go" prefetch={false} href={meta[it.id].rebuild!}>쌍둥이로 다시 풀기 →</Link></> : null}
                </div>
              )}
              {it.state === "pending" && <div className="p-row-note">{it.essay ? "선생님이 풀이를 보고 채점합니다." : "답의 꼴을 선생님이 보고 판정합니다."}</div>}
              {it.note && it.state !== "pending" && <div className="p-row-note" style={{ color: "var(--pine)" }}>선생님 · {it.note}</div>}
            </div>
          );
        })}
      </section>

      <section className="p-stack" style={{ padding: "16px 24px 24px", gap: 10 }}>
        <p className="p-alert" role="status" aria-live="polite">{message}</p>
        <button type="button" className="p-btn p-btn-ember" style={{ height: 48, fontSize: 15 }} disabled={pending || ready.length === 0} aria-busy={pending} onClick={place}>
          {pending ? "채점하는 중" : ready.length ? `제출하기 · ${ready.length}` : items.some((i) => i.state === "retry") ? "새 답을 고르면 제출" : "제출하기"}
        </button>
        {!rebuildCode && <p className="p-note">정답은 보여 주지 않습니다. 맞았는지만 알려 드립니다. 두 번 시도한 문항은 오답 다시 풀기로 넘어갑니다.</p>}
      </section>

      {activeItem && <div aria-hidden style={{ height: activeItem.answer_kind === RANGE ? 460 : 320 }} />}
      {activeItem && activeItem.answer_kind === RANGE && (
        <RangePad
          key={activeItem.id}
          label={activeItem.book_no || activeItem.seq}
          value={values[activeItem.id] ?? ""}
          hint={hints[activeItem.id]}
          onChange={(v) => set(activeItem.id, v)}
          onNext={() => nextCell(activeItem.id)}
          onClose={() => setActive(null)}
        />
      )}
      {activeItem && activeItem.answer_kind !== RANGE && (
        <Keypad
          kind={PAD[activeItem.answer_kind] ?? "number"}
          label={activeItem.book_no || activeItem.seq}
          value={values[activeItem.id] ?? ""}
          onChange={(v) => set(activeItem.id, v)}
          onNext={() => nextCell(activeItem.id)}
          onClose={() => setActive(null)}
        />
      )}
    </>
  );
}
