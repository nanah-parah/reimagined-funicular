import { formatDuration, youtubeEmbed } from "@/lib/platform/library";

// 풀이 영상 한 편. 유튜브면 끼워 넣고, 다른 곳(드라이브 등)이면 새 창 링크.
export default function VideoFrame({ url, seconds, page, title }: { url: string; seconds: number | null; page: string; title: string }) {
  const embed = youtubeEmbed(url);
  const meta = [page, formatDuration(seconds)].filter(Boolean).join(" · ");
  return (
    <figure className="p-video">
      {embed ? (
        <iframe src={embed} title={title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
      ) : (
        <a href={url} target="_blank" rel="noreferrer" className="p-video-link">영상 열기 ↗</a>
      )}
      {meta && <figcaption className="p-label">{meta}</figcaption>}
    </figure>
  );
}
