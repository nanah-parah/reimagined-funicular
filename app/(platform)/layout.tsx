import type { Metadata, Viewport } from "next";
import "./platform.css";

// 파라 플랫폼의 바탕. 사전 진단·설명회(app/(site))와는 다른 디자인 시스템이라 루트 레이아웃을 따로 둔다.
export const metadata: Metadata = {
  title: "parah maths",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f2f0ea",
  width: "device-width",
  initialScale: 1,
};

export default function PlatformLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" data-theme="snow">
      <head>
        {/* 한글 고딕은 Pretendard(OFL, public/fonts/pretendard)를 직접 둔다. 글자 범위별로 나뉘어 화면에 나온 글자의 조각만 받는다. */}
        <link rel="stylesheet" href="/fonts/pretendard/pretendard.css" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;500;700&family=Noto+Serif+KR:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
