import type { Metadata } from "next";
import { requireRole } from "@/lib/platform/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { myAssignments } from "@/lib/platform/studentData";
import { itemsOfAssignment } from "@/lib/platform/assignmentItems";
import { findItem, itemLabels, videoFor } from "@/lib/platform/libraryData";
import { formatDuration } from "@/lib/platform/library";
import VideoFrame from "../../components/VideoFrame";
import { requestVideoAction } from "../actions";
import { volumeOf } from "@/lib/platform/books";
import { allRowsOr } from "@/lib/platform/allRows";

export const metadata: Metadata = { title: "서재 · parah maths" };
export const dynamic = "force-dynamic";

// 풀이 영상 서재. 교재와 번호로 바로 찾는다. 오늘 받은 과제의 문항은 답을 놓은 뒤에 열린다.
export default async function Library({ searchParams }: { searchParams: Promise<{ book?: string; no?: string; asked?: string }> }) {
  const { book = "", no = "", asked } = await searchParams;
  const me = await requireRole("student"); // layout 만 믿지 않고 화면마다 다시 확인
  const supabase = await createSupabaseServer();
  const admin = createSupabaseAdmin();

  const [{ data: books }, { data: mine }, { data: tried }] = await Promise.all([
    supabase.from("textbooks").select("id, title, part, subject").order("title"),
    admin.from("video_requests").select("item_id, done_at, created_at").eq("student_id", me.id).order("created_at", { ascending: false }).limit(20),
    allRowsOr<unknown>(() => supabase.from("attempts").select("item_id").eq("student_id", me.id).order("created_at", { ascending: false }).order("id", { ascending: false })).then((data) => ({ data })),
  ]);
  const triedIds = new Set(((tried ?? []) as { item_id: string }[]).map((t) => t.item_id)); // 최근 것이 앞

  let found = null as Awaited<ReturnType<typeof findItem>>;
  let video = null as Awaited<ReturnType<typeof videoFor>>;
  let locked = false;
  if (book && no) {
    found = await findItem(book, no);
    if (found) {
      // 받은 과제에 든 문항인데 아직 답을 놓지 않았으면 잠근다
      if (!triedIds.has(found.id)) {
        const list = await myAssignments();
        for (const a of list) {
          const ids = (await itemsOfAssignment(supabase, a)).map((i) => i.id);
          if (ids.includes(found.id)) {
            locked = true;
            break;
          }
        }
      }
      if (!locked) video = await videoFor(found.id);
    }
  }
  const asks = (mine ?? []) as { item_id: string; done_at: string | null }[];
  const labels = await itemLabels(asks.map((a) => a.item_id));
  const alreadyAsked = found ? asks.some((a) => a.item_id === found!.id) : false;

  // 내가 답을 놓은 문항 가운데 영상이 있는 것 — 최근 것부터
  const { data: recent } = triedIds.size
    ? await admin.from("videos").select("item_id, seconds, page, created_at").in("item_id", [...triedIds].slice(0, 150)).order("created_at", { ascending: false }).limit(8)
    : { data: [] };
  const recentLabels = await itemLabels(((recent ?? []) as { item_id: string }[]).map((r) => r.item_id));

  return (
    <main>
      <section className="p-pad p-stack" style={{ gap: 4, paddingBottom: 20 }}>
        <div className="p-lead">the explanation, after the attempt.</div>
        <h1 className="p-word-m">library<i>.</i></h1>
        <div className="p-stanza" style={{ marginTop: 6 }}>FIND IT BY BOOK AND NUMBER.</div>
      </section>

      <form method="get" className="p-stack" style={{ padding: "0 24px", gap: 10 }}>
        <div className="p-section-head"><h2 className="p-h2">교재와 번호로 찾기</h2></div>
        <label className="p-field">
          교재
          <select name="book" defaultValue={book} required>
            <option value="">고르기</option>
            {((books ?? []) as { id: string; title: string; part: string; subject: string }[]).map((b) => (
              <option key={b.id} value={b.id}>{b.title} · {volumeOf(b)}</option>
            ))}
          </select>
        </label>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
          <label className="p-field" style={{ flex: 1 }}>
            번호
            <input name="no" defaultValue={no} inputMode="numeric" placeholder="0257" required />
          </label>
          <button className="p-btn" style={{ background: "var(--pine)", color: "var(--paper)" }}>찾기</button>
        </div>
      </form>

      {book && no && (
        <section className="p-stack" style={{ padding: "20px 24px 0", gap: 10 }}>
          {!found && <div className="p-empty"><span>그 번호를 찾지 못했습니다</span><span className="p-note">교재와 번호를 다시 봐 주세요.</span></div>}
          {found && (
            <>
              <div className="p-section-head">
                <h2 className="p-h2">{found.title} {found.book_no || found.seq}</h2>
                <span className="p-label">{found.part}</span>
              </div>
              {locked ? (
                <div className="p-empty">
                  <span style={{ fontWeight: 500, fontSize: 15 }}>오늘 과제 · 답을 놓은 뒤 열립니다</span>
                  <span className="p-note">먼저 스스로 풀고 답을 놓으면, 맞든 틀리든 영상이 열립니다.</span>
                </div>
              ) : video ? (
                <VideoFrame url={video.url} seconds={video.seconds} page={video.page} title={`${found.title} ${found.book_no || found.seq} 풀이`} />
              ) : (
                <div className="p-empty">
                  <span style={{ fontWeight: 500, fontSize: 15 }}>아직 영상이 없습니다</span>
                  {alreadyAsked || asked ? (
                    <span className="p-note">요청했습니다. 영상이 올라오면 이 자리에서 볼 수 있습니다.</span>
                  ) : (
                    <form action={requestVideoAction} style={{ marginTop: 8 }}>
                      <input type="hidden" name="item" value={found.id} />
                      <input type="hidden" name="back" value={`/s/library?book=${book}&no=${encodeURIComponent(no)}`} />
                      <button className="p-btn p-btn-wood" style={{ height: 40 }}>이 문제 설명해 주세요</button>
                      <p className="p-note" style={{ marginTop: 6 }}>요청은 선생님께만 보입니다.</p>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {(recent ?? []).length > 0 && (
        <section className="p-stack" style={{ padding: "24px 24px 0" }}>
          <div className="p-section-head"><h2 className="p-h2">내가 푼 문제의 영상</h2></div>
          {((recent ?? []) as { item_id: string; seconds: number | null; page: string }[]).map((r) => {
            const l = recentLabels.get(r.item_id);
            return (
              <div key={r.item_id} className="p-rb-item">
                <span>{l?.title} {l?.no}</span>
                <span className="p-label">{[r.page, formatDuration(r.seconds)].filter(Boolean).join(" · ")}</span>
              </div>
            );
          })}
        </section>
      )}

      {asks.length > 0 && (
        <section className="p-stack" style={{ padding: "24px 24px 24px" }}>
          <div className="p-section-head"><h2 className="p-h2">내가 요청한 문제</h2></div>
          {asks.map((a) => {
            const l = labels.get(a.item_id);
            return (
              <div key={a.item_id} className="p-rb-item">
                <span>{l?.title} {l?.no}</span>
                <span className="p-label" style={{ color: a.done_at ? "var(--moss)" : undefined }}>{a.done_at ? "영상 올라옴" : "기다리는 중"}</span>
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
