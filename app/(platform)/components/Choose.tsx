"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

// 앱 디자인의 고르기 목록(원장 12-16: 맥 기본 고르기 창의 파란 강조 대신).
// 폼에는 숨은 칸(name)으로 값을 보낸다. 키보드: ↑↓ 옮기기, Enter·Space 고르기, Esc 닫기, 글자로 바로 가기.
export type ChooseOption = { value: string; label: string; disabled?: boolean };

export default function Choose({
  name,
  options,
  defaultValue = "",
  value: controlled,
  onChange,
  placeholder = "고르기",
  required = false,
  label,
  compact = false,
}: {
  name?: string;
  options: ChooseOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  label?: string; // 화면 읽기 프로그램용 이름(감싼 label 글이 없을 때)
  compact?: boolean;
}) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // 표·스크롤 칸 안에서도 잘리지 않게 화면 기준(fixed)으로 띄운다. 아래 자리가 모자라면 위로 연다
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number; max: number }>();
  const box = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value && o.value !== "");

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const away = (e: Event) => {
      if (!(e.target instanceof Node && list.current?.contains(e.target))) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
    };
  }, [open]);

  useEffect(() => {
    if (!open || active < 0) return;
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const pick = (o: ChooseOption) => {
    if (o.disabled) return;
    if (controlled === undefined) setOwn(o.value);
    onChange?.(o.value);
    setOpen(false);
    btn.current?.focus();
  };

  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (!options[i].disabled) return i;
    return from;
  };

  const show = () => {
    const r = btn.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 200 && above > below;
    setPlace(up
      ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 4, max: Math.min(336, above) }
      : { left: r.left, width: r.width, top: r.bottom + 4, max: Math.min(336, below) });
    const at = options.findIndex((o) => o.value === value);
    setActive(at >= 0 ? at : step(-1, 1));
    setOpen(true);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Tab") return setOpen(false);
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => step(a, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => step(a, -1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(step(-1, 1)); }
    else if (e.key === "End") { e.preventDefault(); setActive(step(options.length, -1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const at = options.findIndex((o, i) => i > active && !o.disabled && o.label.toLowerCase().startsWith(k));
      const wrap = at >= 0 ? at : options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(k));
      if (wrap >= 0) setActive(wrap);
    }
  };

  return (
    <span ref={box} className={compact ? "p-choose p-choose-compact" : "p-choose"}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={btn}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        className="p-choose-btn"
        data-empty={current ? undefined : ""}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span className="p-choose-text">{current?.label ?? placeholder}</span>
        <svg className="p-choose-caret" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      {required && (
        // 빈 채로 보내려 하면 브라우저가 이 칸 자리에서 알려 준다. 감싼 label 은 단추를 먼저 잡는다
        <input className="p-choose-req" tabIndex={-1} aria-hidden required value={value} onChange={() => {}} onFocus={() => btn.current?.focus()} />
      )}
      {open && (
        <ul
          ref={list}
          id={id}
          role="listbox"
          className="p-choose-list"
          style={place && { left: place.left, minWidth: place.width, top: place.top, bottom: place.bottom, maxHeight: place.max }}
          onClick={(e) => e.preventDefault()}
        >
          {options.map((o, i) => (
            <li
              key={o.value + i}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              data-active={i === active ? "" : undefined}
              onMouseEnter={() => !o.disabled && setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault(); // 감싼 label 이 단추를 다시 눌러 목록을 다시 여는 것을 막는다
                pick(o);
              }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
