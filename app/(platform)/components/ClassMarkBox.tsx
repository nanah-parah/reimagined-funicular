"use client";

import { useRef, useState } from "react";
import { classMarkAction } from "../d/attendance/actions";
import { DlgHead, SmsCheck, dayKo, nowHm, useTime } from "./markParts";

// 반 등·하원 창(매쓰플랫 반 창 흐름, 원장 12-16). 왼쪽 등원 · 오른쪽 하원, 고른 학생만 한 번에.
// 시각은 창을 여는 순간의 지금으로 채워 두고, 누르기 전에 고칠 수 있다.

type P = { id: string; name: string };

function Column({ title, name, people, picked, setPicked }: {
  title: string; name: "in" | "out"; people: P[]; picked: Set<string>; setPicked: (s: Set<string>) => void;
}) {
  const all = people.length > 0 && picked.size === people.length;
  const some = picked.size > 0 && !all;
  return (
    <fieldset className="p-att-col" disabled={!people.length}>
      <label className="p-att-all">
        <input
          type="checkbox"
          checked={all}
          ref={(el) => { if (el) el.indeterminate = some; }}
          onChange={() => setPicked(all ? new Set() : new Set(people.map((p) => p.id)))}
        />
        <b>{title}</b> <span>{people.length}명</span>
      </label>
      <ul>
        {people.map((p) => (
          <li key={p.id}>
            <label>
              <input
                type="checkbox"
                name={name}
                value={p.id}
                checked={picked.has(p.id)}
                onChange={() => {
                  const n = new Set(picked);
                  if (n.has(p.id)) n.delete(p.id);
                  else n.add(p.id);
                  setPicked(n);
                }}
              />
              {p.name}
            </label>
          </li>
        ))}
        {!people.length ? <li className="p-att-none">{name === "in" ? "등원할 학생이 없습니다" : "하원할 학생이 없습니다"}</li> : null}
      </ul>
    </fieldset>
  );
}

export default function ClassMarkBox({ name, toIn, toOut, day, isToday, start, here, sms }: {
  name: string; toIn: P[]; toOut: P[]; day: string; isToday: boolean; start: string | null; here: string; sms: boolean;
}) {
  const t = useTime();
  const [pin, setPin] = useState<Set<string>>(new Set());
  const [pout, setPout] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        className="p-btn p-btn-line"
        onClick={() => {
          t.reset(isToday ? nowHm() : start ?? "");
          setPin(new Set());
          setPout(new Set());
          setBusy(false);
          ref.current?.showModal();
          requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[data-focus]")?.focus());
        }}
      >
        반 등·하원
      </button>
      <dialog ref={ref} className="p-dlg p-dlg-wide" aria-label={`${name} 등·하원`}>
        <form action={classMarkAction} onSubmit={() => setBusy(true)}>
          <DlgHead title={`${name} 등·하원`} close={() => ref.current?.close()} />
          <input type="hidden" name="day" value={day} />
          <input type="hidden" name="back" value={here} />
          {start ? <input type="hidden" name="start" value={start} /> : null}
          {t.touched ? <input type="hidden" name="time" value={t.value} /> : null}
          <dl className="p-dlg-dl" tabIndex={-1} data-focus="">
            <dt>날짜</dt>
            <dd>{dayKo(day)}</dd>
            <dt>시각</dt>
            <dd><input type="time" value={t.value} onChange={(e) => t.set(e.target.value)} aria-label="등·하원 시각" /></dd>
          </dl>
          {isToday && sms ? <SmsCheck word="등·하원" /> : null}
          <div className="p-att-cols">
            <Column title="등원" name="in" people={toIn} picked={pin} setPicked={setPin} />
            {isToday ? <Column title="하원" name="out" people={toOut} picked={pout} setPicked={setPout} /> : null}
          </div>
          <div className="p-att-cols">
            <button className="p-btn p-dlg-go" name="act" value="in" disabled={!pin.size || busy}>등원하기{pin.size ? ` ${pin.size}명` : ""}</button>
            {isToday ? <button className="p-btn p-dlg-go" name="act" value="out" disabled={!pout.size || busy}>하원하기{pout.size ? ` ${pout.size}명` : ""}</button> : null}
          </div>
        </form>
      </dialog>
    </>
  );
}
