import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 서술형 풀이 사진 — 휴대폰에서 줄여 보내지만(1600px), 여유를 둔다. Vercel 한도는 4.5MB.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
