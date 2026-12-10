"use client";

import { useMemo, useState, useTransition } from "react";
import type { SheetItem } from "@/lib/platform/studentData";
import { MAX_TRIES, canSubmit, type ItemState } from "@/lib/platform/progress";
import { placeAnswers } from "../../actions";
import Keypad, { type PadKind } from "./Keypad";

// 답 종류 → 입력 방식. 객관식은 번호 버튼, 수 계열은 키패드, 식 계열은 자판.
const PAD: Record<string, PadKind> = { 수: "number", 소수: "number", 분수: "number", 근호: "root" };
const FREE = new Set(["식", "여러 답", "범위", "문장"]);
const FREE_HINT: Record<string, string> = {
  식: "예: 3x^2-9x+6",
  "여러 답": "쉼표로 나눠 쓰기",
  범위: "예: -1<x<=2",
  문장: "짧게",
};

const WORD: Record<ItemState, string> = { open: "—", correct: "맞음", retry: "다시", wrong: "넘김", pending: "확인 중" };

export default function AnswerSheet({ assignmentId, items: initial }: { assignmentId: string; items: SheetItem[] }) {
  const [items, setItems] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.filter((i) => i.state === "retry").map((i) => [i.id, i.last]))
  );
  const [active, setActive] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const done = items.filter((i) => !canSubmit(i.state)).length;
  const ready = useMemo(
    () => items.filter((i) => canSubmit(i.state) && (values[i.id] ?? "").trim()),
    [items, values]
  );
  const activeItem = items.find((i) => i.id === active);

  function set(id: string, v: string) {
    setValues((s) => ({ ...s, [id]: v }));
  }

  function nextCell(fromId: string) {
    const idx = items.findIndex((i) => i.id === fromId);
    const next = items.slice(idx + 1).find((i) => canSubmit(i.state) && PAD[i.answer_kind]);
    setActive(next?.id ?? null);
  }

  function place() {
    setMessage("");
    const entries = ready.map((i) => ({ itemId: i.id, value: values[i.id] }));
    start(async () => {
      const res = await placeAnswers(assignmentId, entries);
      if ("error" in res) {
        setMessage(res.error);
        return;
      }
      const by = new Map(res.placed.map((p) => [p.itemId, p.verdict]));
      setItems((list) =>
        list.map((i) => {
          const v = by.get(i.id);
          if (!v) return i;
          const tries = i.tries + 1;
          const state: ItemState = v === "correct" ? "correct" : v === "pending" ? "pending" : tries >= MAX_TRIES ? "wrong" : "retry";
          return { ...i, tries, state, last: values[i.id] ?? "" };
        })
      );
      const right = res.placed.filter((p) => p.verdict === "correct").length;
      setMessage(`${res.placed.length}문항을 놓았습니다. 맞음 ${right}.`);
      setActive(null);
    });
  }

  if (items.length === 0) {
    return (
      <section style={{ padding: "0 24px" }}>
        <div className="p-empty">
          <span style={{ fontFamily: "var(--serif)", fontSize: 15 }}>이 과제에 놓일 문항이 아직 없습니다</span>
          <span className="p-note">선생님께 말씀해 주세요.</span>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="p-label" style={{ padding: "0 24px 8px" }}>
        {done} / {items.length} · answers are checked, never shown
      </div>

      <section className="p-stack" style={{ padding: "0 24px" }}>
        {items.map((it) => {
          const open = canSubmit(it.state);
          const v = values[it.id] ?? (open ? "" : it.last);
          return (
            <div key={it.id} className="p-row" data-state={it.state}>
              <div className="p-row-main">
                <span className="p-row-no">{it.book_no || it.seq}</span>

                {it.answer_kind === "객관식" ? (
                  <div className="p-choices" role="radiogroup" aria-label={`${it.book_no}번 답`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={v === String(n)}
                        disabled={!open}
                        onClick={() => set(it.id, String(n))}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : FREE.has(it.answer_kind) || !PAD[it.answer_kind] ? (
                  <input
                    className="p-cell"
                    value={v}
                    disabled={!open}
                    placeholder={FREE_HINT[it.answer_kind] ?? ""}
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
                    aria-label={`${it.book_no}번 답 — 키패드`}
                    aria-pressed={active === it.id}
                    disabled={!open}
                    onClick={() => setActive(it.id)}
                  >
                    {v || <span className="p-muted"> </span>}
                  </button>
                )}

                <span className="p-row-verdict">{WORD[it.state]}</span>
              </div>
              {it.state === "retry" && <div className="p-row-note">한 번 더 볼 수 있습니다 · 남은 시도 {MAX_TRIES - it.tries}</div>}
              {it.state === "wrong" && <div className="p-row-note">두 번 시도했습니다. 오답 다시 풀기로 넘어갑니다.</div>}
              {it.state === "pending" && <div className="p-row-note">답의 꼴을 선생님이 보고 판정합니다.</div>}
            </div>
          );
        })}
      </section>

      <section className="p-stack" style={{ padding: "16px 24px 24px", gap: 10 }}>
        <p className="p-alert" role="status" aria-live="polite">{message}</p>
        <button type="button" className="p-btn p-btn-ember" style={{ height: 48, fontSize: 15 }} disabled={pending || ready.length === 0} onClick={place}>
          {pending ? "채점하는 중" : ready.length ? `답 놓기 · ${ready.length}` : "답 놓기"}
        </button>
        <p className="p-note">정답은 보여 주지 않습니다. 맞았는지만 알려 드립니다. 두 번 시도한 문항은 오답 다시 풀기로 넘어갑니다.</p>
      </section>

      {activeItem && <div aria-hidden style={{ height: 320 }} />}
      {activeItem && (
        <Keypad
          kind={PAD[activeItem.answer_kind]}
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
