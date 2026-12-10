import { ImageResponse } from "next/og";
import { reportByToken } from "@/lib/platform/reportData";
import { splitBody } from "@/app/(platform)/components/ReportPhone";

// 카톡으로 보내는 낱장 네 장 — 1080×1350. 휴대폰 보고서와 같은 순서·같은 글.
const C = { paper: "#FAF9F5", pine: "#1C2620", steel: "#5C6468", smoke: "#A3A8A4", glass: "#E1E6E2", moss: "#556343", wood: "#7E5E43" };

async function font(family: string, weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; n: string }> }) {
  const { token, n } = await params;
  const r = await reportByToken(token);
  const page = Number(n);
  if (!r || !(page >= 1 && page <= 4)) return new Response("not found", { status: 404 });
  const l = r.ledger;
  const month = `${Number(l.period.slice(5, 7))}월`;
  const [a, b] = splitBody(r.body);

  const head = (label: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: `6px solid ${C.pine}`, paddingBottom: 20, marginBottom: 44 }}>
      <span style={{ fontFamily: "Archivo Black", fontSize: 40, color: C.pine }}>parah maths</span>
      <span style={{ fontSize: 30, color: C.steel }}>{label} · {page} / 4</span>
    </div>
  );
  const prose = (ps: string[]) => {
    const len = ps.join("").length;
    const size = len > 520 ? 32 : len > 380 ? 36 : 40;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        {ps.map((p, i) => (
          <div key={i} style={{ fontFamily: "Noto Serif KR", fontSize: size, lineHeight: 1.75, color: "#111" }}>{p}</div>
        ))}
      </div>
    );
  };

  let body: React.ReactNode;
  if (page === 1) {
    const nums: [string, string][] = [["답을 놓은 문항", `${l.items}`], ["답을 놓은 날", `${l.days}일`], ["처음 시도에 맞힘", `${l.firstTry}%`], ["두 번째까지", `${l.final}%`]];
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {head("학습 보고서")}
        <span style={{ fontSize: 36, color: C.wood, fontWeight: 700 }}>{month} 학습 보고서</span>
        <span style={{ fontFamily: "Noto Serif KR", fontSize: 96, color: C.pine, marginTop: 12, marginBottom: 48 }}>{r.name}</span>
        <div style={{ display: "flex", flexWrap: "wrap", borderTop: `3px solid ${C.pine}` }}>
          {nums.map(([k, v]) => (
            <div key={k} style={{ width: "50%", display: "flex", flexDirection: "column", padding: "28px 0", borderBottom: `2px solid ${C.smoke}` }}>
              <span style={{ fontSize: 30, color: C.steel }}>{k}</span>
              <span style={{ display: "flex", alignItems: "baseline", fontFamily: "Archivo Black", fontSize: 88, color: C.pine }}>{v.replace(/[일%]/, "")}<span style={{ fontFamily: "Noto Sans KR", fontSize: 40, color: C.steel, marginLeft: 6 }}>{v.match(/[일%]/)?.[0] ?? ""}</span></span>
            </div>
          ))}
        </div>
        <span style={{ fontSize: 28, color: C.steel, marginTop: 36, lineHeight: 1.6 }}>앱에 놓은 답으로 센 숫자입니다. 종이로만 푼 문제와 수업 중 풀이는 들어 있지 않습니다.</span>
      </div>
    );
  } else if (page === 2) {
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {head("유형")}
        <span style={{ fontFamily: "Noto Serif KR", fontSize: 44, color: C.pine, marginBottom: 36 }}>처음 시도의 정답률이 낮은 유형</span>
        {l.low.length === 0 && <span style={{ fontSize: 34, color: C.steel }}>세 문항 이상 푼 유형 가운데 놓친 유형이 없습니다.</span>}
        {l.low.map((t) => (
          <div key={t.code} style={{ display: "flex", flexDirection: "column", marginBottom: 36 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 36, color: C.pine }}>
              <span>{t.name || t.code}</span>
              <span style={{ fontWeight: 700 }}>{t.right} / {t.items}</span>
            </div>
            <div style={{ display: "flex", height: 18, background: C.glass, marginTop: 12 }}>
              <div style={{ width: `${Math.max(2, t.rate)}%`, background: C.wood }} />
            </div>
          </div>
        ))}
        {l.full.length > 0 && <span style={{ fontFamily: "Noto Serif KR", fontSize: 44, color: C.pine, margin: "28px 0 24px" }}>모두 맞힌 유형</span>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          {l.full.slice(0, 8).map((t) => (
            <span key={t.code} style={{ border: `2px solid ${C.moss}`, color: C.moss, fontSize: 30, padding: "8px 18px" }}>{t.name || t.code}</span>
          ))}
        </div>
      </div>
    );
  } else {
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {head(page === 3 ? (r.reader === "student" ? "선생님 글" : "원장 글") : "이어서")}
        {prose(page === 3 ? a : b)}
        {page === 4 && <span style={{ fontSize: 28, color: C.steel, marginTop: 48, alignSelf: "flex-end" }}>파라수학 · 010.3975.4975</span>}
      </div>
    );
  }

  const text = [r.name, r.body, ...l.low.map((t) => t.name), ...l.full.map((t) => t.name), "학습보고서유형원장선생님글이어서답을놓은문항날처음시도에맞힘두번째까지앱에센숫자입니다종이로만푼문제와수업중풀이는들어있지않습니다정답률이낮은모두맞힌세이상가운데놓친없습니다파라수학월일0123456789/%·."].join("");
  const [serif, sans, sansB, black] = await Promise.all([
    font("Noto+Serif+KR", 400, text),
    font("Noto+Sans+KR", 400, text),
    font("Noto+Sans+KR", 700, text),
    font("Archivo+Black", 400, "parahmths0123456789%"),
  ]);
  const fonts = [
    ...(serif ? [{ name: "Noto Serif KR", data: serif, weight: 400 as const }] : []),
    ...(sans ? [{ name: "Noto Sans KR", data: sans, weight: 400 as const }] : []),
    ...(sansB ? [{ name: "Noto Sans KR", data: sansB, weight: 700 as const }] : []),
    ...(black ? [{ name: "Archivo Black", data: black, weight: 400 as const }] : []),
  ];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.paper, padding: "72px 80px", fontFamily: "Noto Sans KR", wordBreak: "keep-all" }}>
        {body}
      </div>
    ),
    { width: 1080, height: 1350, fonts, headers: { "cache-control": "private, no-store" } }
  );
}
