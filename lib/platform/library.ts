// 서재 — 풀이 영상. 순수 함수만.

// 유튜브 링크 → 끼워 넣기 주소. 유튜브가 아니면 null(그냥 링크로 연다).
export function youtubeEmbed(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id = "";
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v") ?? "";
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
      id = m?.[1] ?? "";
    }
  }
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  const t = u.searchParams.get("t") ?? u.searchParams.get("start");
  const start = t ? parseDuration(t.replace(/s$/, "")) : null;
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? `&start=${start}` : ""}`;
}

// "4:12", "4분 12초", "252" → 초
export function parseDuration(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  let m = s.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = s.match(/^(?:(\d+)\s*분)?\s*(?:(\d+)\s*초)?$/);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  if (/^\d+$/.test(s)) return Number(s);
  return null;
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}분${s ? ` ${s}초` : ""}` : `${s}초`;
}

// 학생이 적은 번호 → 교재 안의 고유 번호(seq) 후보. 0257, 257, 서01 모두 받는다.
export function seqCandidates(no: string): string[] {
  const v = no.trim();
  if (!v) return [];
  if (/^\d+$/.test(v)) return [...new Set([v.padStart(4, "0"), v])];
  return [v];
}
