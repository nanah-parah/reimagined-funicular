"use client";

import { useState } from "react";

type Part = "sheet" | "student" | "teacher";
const LABEL: Record<Part, string> = { sheet: "문제지", student: "학생용 해설", teacher: "선생님용 해설" };

// 학습지 PDF 내려받기. 서버가 화면과 같은 인쇄 규칙으로 A4 PDF 를 만들어 이름 붙여 보낸다.
export default function PdfButtons({ href, parts }: { href: string; parts: Part[] }) {
  const [busy, setBusy] = useState<Part | null>(null);
  const [err, setErr] = useState("");
  async function get(part: Part) {
    setBusy(part);
    setErr("");
    try {
      const r = await fetch(`${href}?part=${part}`, { cache: "no-store" });
      if (!r.ok) throw new Error((await r.text()) || "PDF를 만들지 못했습니다.");
      const cd = r.headers.get("content-disposition") ?? "";
      const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
      const name = m ? decodeURIComponent(m[1]) : "학습지.pdf";
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "PDF를 만들지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <span className="ws-pdf">
      <span className="p-label">PDF</span>
      {parts.map((p) => (
        <button key={p} type="button" onClick={() => get(p)} disabled={busy !== null} aria-busy={busy === p || undefined}>
          {busy === p ? "만드는 중" : LABEL[p]}
        </button>
      ))}
      {err ? <span className="p-note" style={{ color: "var(--ember)" }}>{err}</span> : null}
    </span>
  );
}
