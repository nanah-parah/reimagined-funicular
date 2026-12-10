"use client";

// 되돌릴 수 없는 동작 앞에서 한 번 묻는 버튼. 서버 폼 안에 넣어 쓴다.
export default function ConfirmButton({ message, className, children }: { message: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
