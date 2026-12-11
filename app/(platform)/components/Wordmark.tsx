"use client";

// 왼쪽 위 parah maths — 누르면 지금 화면을 처음부터 다시 불러온다(원장 요청 12-11).
export default function Wordmark() {
  return (
    <button
      type="button"
      className="p-wordmark p-wordmark-btn"
      title="새로 고침"
      onClick={() => window.location.reload()}
    >
      parah maths
    </button>
  );
}
