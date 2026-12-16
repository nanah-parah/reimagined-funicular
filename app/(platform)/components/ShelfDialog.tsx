"use client";

import { useRef } from "react";
import ShelfPick from "./ShelfPick";
import { DlgHead } from "./markParts";

// 「+ 다른 교재 출제」 — 매쓰플랫처럼 창으로 열리는 「전체 교재 목록」(원장 12-16).
type Props = React.ComponentProps<typeof ShelfPick>;

export default function ShelfDialog(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="p-btn p-btn-line" onClick={() => ref.current?.showModal()}>+ 다른 교재 출제</button>
      <dialog ref={ref} className="p-dlg p-shelf-dlg" aria-label="전체 교재 목록">
        <div className="p-shelf-dlg-in">
          <DlgHead title="다른 교재 출제" close={() => ref.current?.close()} />
          <ShelfPick {...props} />
        </div>
      </dialog>
    </>
  );
}
