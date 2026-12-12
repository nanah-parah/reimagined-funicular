import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 서술형 풀이 사진 — 휴대폰에서 줄여 보내지만(1600px), 여유를 둔다. Vercel 한도는 4.5MB.
  // 학습지 PDF 내려받기: 서버에서 크로미움으로 화면을 A4 PDF 로 찍는다. 압축된 크로미움 파일을 함수에 함께 싣는다.
  outputFileTracingIncludes: {
    "/d/worksheets/*/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/t/worksheets/*/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
