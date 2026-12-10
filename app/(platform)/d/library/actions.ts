"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/platform/session";
import { findItem } from "@/lib/platform/libraryData";
import { parseDuration, youtubeEmbed } from "@/lib/platform/library";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

// 풀이 영상 올리기 — 교재와 번호로 문항을 찾아 링크를 붙인다. 그 문항의 요청은 '올라옴'으로 바뀐다.
export async function addVideoAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const base = me.role === "teacher" ? "/t/library" : "/d/library";
  const fail = (m: string) => redirect(`${base}?error=${encodeURIComponent(m)}`);
  const url = s(form, "url");
  if (!/^https:\/\//.test(url)) fail("https:// 로 시작하는 영상 링크를 넣어 주세요.");
  const item = await findItem(s(form, "book"), s(form, "no"));
  if (!item) fail("그 교재에서 번호를 찾지 못했습니다.");
  const admin = createSupabaseAdmin();
  const { error } = await admin.from("videos").insert({
    created_by: me.id,
    item_id: item!.id,
    url,
    seconds: parseDuration(s(form, "length")),
    page: s(form, "page"),
    note: s(form, "note"),
  });
  if (error) fail(`올리지 못했습니다. ${error.message}`);
  await admin.from("video_requests").update({ done_at: new Date().toISOString() }).eq("item_id", item!.id).is("done_at", null);
  await admin.from("audit_log").insert({ actor_id: me.id, text: `풀이 영상 — ${item!.title} ${item!.book_no || item!.seq}${youtubeEmbed(url) ? "" : " (외부 링크)"}` });
  revalidatePath(base);
  revalidatePath("/s/library");
  redirect(`${base}?added=${encodeURIComponent(`${item!.title} ${item!.book_no || item!.seq}`)}`);
}

// 지우기 — 원장·부원장은 모두, 강사는 자기가 올린 것만
export async function removeVideoAction(form: FormData) {
  const me = await requireRole("director", "vice", "teacher");
  const base = me.role === "teacher" ? "/t/library" : "/d/library";
  const admin = createSupabaseAdmin();
  let q = admin.from("videos").delete().eq("id", s(form, "id"));
  if (me.role === "teacher") q = q.eq("created_by", me.id);
  await q;
  revalidatePath(base);
  redirect(base);
}
