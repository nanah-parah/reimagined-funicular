import "server-only";
import puppeteer, { type Browser } from "puppeteer-core";

// 화면을 그대로 A4 PDF 로. 인쇄 창과 같은 @media print 규칙(도구 줄 숨김, @page A4 여백 0)을 쓴다.
// 운영(Vercel)은 @sparticuz/chromium, 이 컴퓨터에서 시험할 때는 PDF_CHROME_PATH 의 크로미움.
async function launch(): Promise<Browser> {
  const local = process.env.PDF_CHROME_PATH;
  if (local) {
    return puppeteer.launch({ executablePath: local, headless: true, args: ["--no-sandbox", "--font-render-hinting=none"] });
  }
  const chromium = (await import("@sparticuz/chromium")).default;
  chromium.setGraphicsMode = false;
  return puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: [...chromium.args, "--font-render-hinting=none"], headless: "shell" }),
    executablePath: await chromium.executablePath(),
    headless: "shell",
  });
}

export type PageCookie = { name: string; value: string };

// url 의 쪽을 연 사람의 쿠키로 열어 PDF 바이트를 돌려준다. 로그인 화면으로 튕기면 null.
export async function pagePdf(url: string, cookies: PageCookie[]): Promise<Uint8Array | null> {
  const u = new URL(url);
  const browser = await launch();
  try {
    if (cookies.length) {
      await browser.setCookie(
        ...cookies.map((c) => ({ name: c.name, value: c.value, domain: u.hostname, path: "/", secure: u.protocol === "https:" })),
      );
    }
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 1600 });
    await page.goto(url, { waitUntil: "networkidle0", timeout: 45_000 });
    if (new URL(page.url()).pathname !== u.pathname) return null;
    // 글꼴과 해설 그림이 다 들어온 뒤에 찍는다
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images)
          .filter((im) => !im.complete)
          .map((im) => new Promise((r) => { im.onload = im.onerror = r; })),
      );
    });
    return await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}
