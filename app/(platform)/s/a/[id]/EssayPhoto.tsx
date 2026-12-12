"use client";

import { useRef, useState, useTransition } from "react";
import { placePhoto } from "../../actions";

// 서술형: 풀이를 종이에 쓰고 사진으로 놓는다. 휴대폰에서 긴 변 1600px JPEG 로 줄여 보낸다.
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("blob"))), "image/jpeg", 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function EssayPhoto({ assignmentId, itemId, label, onPlaced }: { assignmentId: string; itemId: string; label: string; onPlaced: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  function pick(file: File | undefined) {
    if (!file) return;
    setMessage("");
    start(async () => {
      let blob: Blob = file;
      try {
        blob = await shrink(file);
      } catch {
        // 줄이지 못하면(HEIC 등) 원본 그대로 — 서버가 형식을 다시 본다
      }
      const f = new FormData();
      f.set("assignment", assignmentId);
      f.set("item", itemId);
      f.set("value", value);
      f.set("photo", new File([blob], "answer.jpg", { type: blob.type || file.type }));
      const res = await placePhoto(f);
      if ("error" in res) setMessage(res.error);
      else onPlaced();
    });
  }

  return (
    <div className="p-essay">
      <input className="p-cell" value={value} placeholder="마지막 답 (없으면 비움)" aria-label={`${label}번 마지막 답`} onChange={(e) => setValue(e.target.value)} />
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" className="p-btn p-btn-wood" style={{ height: 44 }} disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "올리는 중" : "풀이 사진 올리기"}
      </button>
      {message && <p className="p-row-note" role="alert">{message}</p>}
    </div>
  );
}
