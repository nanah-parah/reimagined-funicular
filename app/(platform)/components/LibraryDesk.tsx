import { createSupabaseAdmin } from "@/lib/supabase/admin";
import Mast, { Num } from "./Mast";
import type { Me } from "@/lib/platform/session";
import { itemLabels } from "@/lib/platform/libraryData";
import { formatDuration, youtubeEmbed } from "@/lib/platform/library";
import { addVideoAction, removeVideoAction } from "../d/library/actions";
import { volumeOf } from "@/lib/platform/books";
import { allRowsOr } from "@/lib/platform/allRows";

// 서재 — 선생님 쪽. 학생 요청(이름 없이 수만), 영상 올리기, 올린 영상.
export default async function LibraryDesk({ me, error, added }: { me: Me; error?: string; added?: string }) {
  const admin = createSupabaseAdmin();
  const [{ data: books }, reqs, { data: vids }] = await Promise.all([
    admin.from("textbooks").select("id, title, part, subject").order("title"),
    allRowsOr<{ item_id: string; created_at: string }>(() => admin.from("video_requests").select("item_id, created_at").is("done_at", null).order("created_at").order("id")),
    admin.from("videos").select("id, item_id, url, seconds, page, created_at, created_by").order("created_at", { ascending: false }).limit(40),
  ]);
  const asked = new Map<string, { n: number; first: string }>();
  for (const r of reqs) {
    const e = asked.get(r.item_id) ?? { n: 0, first: r.created_at };
    e.n += 1;
    asked.set(r.item_id, e);
  }
  const queue = [...asked.entries()].sort((a, b) => b[1].n - a[1].n || a[1].first.localeCompare(b[1].first));
  const videos = (vids ?? []) as { id: string; item_id: string; url: string; seconds: number | null; page: string; created_at: string; created_by: string | null }[];
  const labels = await itemLabels([...queue.map(([id]) => id), ...videos.map((v) => v.item_id)]);
  const bookList = (books ?? []) as { id: string; title: string; part: string; subject: string }[];

  return (
    <div className="p-desk">
      <Mast word="library" title="풀이 영상 서재" note="학생은 답을 놓은 뒤에 영상을 봅니다" aside={<><Num n={queue.length} label="설명 요청" /><Num n={videos.length} label="올린 영상" /></>} />
      <main className="p-main" style={{ gap: 28 }}>

        <section className="p-stack" style={{ gap: 8 }}>
          <div className="p-section-head">
            <h2 className="p-h2">설명해 달라는 문제</h2>
            <span className="p-note">{queue.length}문제 · 많이 요청한 순</span>
          </div>
          {queue.length === 0 ? (
            <div className="p-empty"><span className="p-note">기다리는 요청이 없습니다.</span></div>
          ) : (
            <table className="p-table p-table-tight">
              <thead><tr><th scope="col">문제</th><th scope="col">학생</th><th scope="col">처음 요청</th></tr></thead>
              <tbody>
                {queue.map(([id, e]) => {
                  const l = labels.get(id);
                  return (
                    <tr key={id}>
                      <th scope="row">{l?.title} <span className="p-mono">{l?.no}</span></th>
                      <td className="p-mono">{e.n}명</td>
                      <td className="p-muted p-mono">{e.first.slice(5, 10).replace("-", ".")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="p-stack" style={{ gap: 8 }}>
          <div className="p-section-head">
            <h2 className="p-h2">올린 영상</h2>
            <span className="p-note">최근 {videos.length}편</span>
          </div>
          <table className="p-table p-table-tight">
            <tbody>
              {videos.map((v) => {
                const l = labels.get(v.item_id);
                const mineOrBoss = me.role !== "teacher" || v.created_by === me.id;
                return (
                  <tr key={v.id}>
                    <th scope="row">{l?.title} <span className="p-mono">{l?.no}</span></th>
                    <td className="p-muted">{[v.page, formatDuration(v.seconds)].filter(Boolean).join(" · ")}</td>
                    <td><a href={v.url} target="_blank" rel="noreferrer" className="p-note">{youtubeEmbed(v.url) ? "유튜브" : "링크"} ↗</a></td>
                    <td style={{ textAlign: "right" }}>
                      {mineOrBoss && (
                        <form action={removeVideoAction}>
                          <input type="hidden" name="id" value={v.id} />
                          <button className="p-link-btn">지우기</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>

      <aside className="p-aside p-stack" style={{ gap: 16 }}>
        {error && <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>{error}</p>}
        {added && <p className="p-alert" role="status" style={{ color: "var(--moss)" }}>{added} 영상을 올렸습니다.</p>}
        <form action={addVideoAction} className="p-form">
          <h2 className="p-h2">영상 올리기</h2>
          <label className="p-field">
            교재
            <select name="book" required defaultValue="">
              <option value="">고르기</option>
              {bookList.map((b) => <option key={b.id} value={b.id}>{b.title} · {volumeOf(b)}</option>)}
            </select>
          </label>
          <div className="p-grid2">
            <label className="p-field">번호<input name="no" required placeholder="0257" /></label>
            <label className="p-field">쪽<input name="page" placeholder="p.86" /></label>
          </div>
          <label className="p-field">영상 링크<input name="url" required placeholder="https://youtu.be/…" /></label>
          <label className="p-field">길이<input name="length" placeholder="4:12" /></label>
          <p className="p-note">유튜브는 「일부 공개」로 올리면 링크를 아는 사람만 봅니다. 드라이브 링크도 됩니다.</p>
          <button className="p-btn p-btn-ember">올리기</button>
        </form>
      </aside>
    </div>
  );
}
