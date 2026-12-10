import type { ReactNode } from "react";

// 화면 머리 — 학습지 마스트헤드의 말투를 화면에도. 큰 낱말 하나(소문자) + 한글 한 줄 + 오른쪽 숫자.
// 큰 낱말은 화면의 이름이고, 한글 줄이 무엇을 하는 곳인지 말한다.
export default function Mast({ word, title, note, aside }: { word: string; title: string; note?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="p-mast">
      <div className="p-mast-l">
        <p className="p-mast-word" aria-hidden="true">
          {word}<i>.</i>
        </p>
        <div className="p-mast-sub">
          <h1>{title}</h1>
          {note ? <span>{note}</span> : null}
        </div>
      </div>
      {aside ? <div className="p-mast-aside">{aside}</div> : null}
    </header>
  );
}

// 머리 오른쪽에 서는 숫자 하나
export function Num({ n, of, label }: { n: number | string; of?: number | string; label: string }) {
  return (
    <div className="p-num">
      <b>
        {n}
        {of !== undefined ? <small>/ {of}</small> : null}
      </b>
      <span>{label}</span>
    </div>
  );
}
