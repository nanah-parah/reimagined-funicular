import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Verdict } from "./grading";
import { buildLedger, type Ledger, type LedgerAttempt, type Reader } from "./ledger";
import { allRowsOr } from "./allRows";

// 학습 보고서 자료 — 서비스 키. 원장·부원장 화면과, 토큰으로 여는 학부모 링크가 쓴다.

export type Report = {
  id: string;
  student_id: string;
  kind: string;
  period: string;
  reader: Reader;
  ledger: Ledger;
  body: string;
  memo: string;
  status: "draft" | "sent";
  token: string | null;
  sent_at: string | null;
  sent_via: string;
  updated_at: string;
};

export async function ledgerFor(studentId: string, period: string): Promise<Ledger> {
  const admin = createSupabaseAdmin();
  const [y, m] = period.split("-").map(Number);
  // 지난달 1일(한국 시각)부터 — 비교용
  const from = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1) - 9 * 3600 * 1000).toISOString();
  const data = await allRowsOr<unknown>(() =>
    admin
      .from("attempts")
      .select("item_id, verdict, created_at, items(parah_code, twin_step)")
      .eq("student_id", studentId)
      .gte("created_at", from)
      .order("created_at")
      .order("id")
  );
  type R = { item_id: string; verdict: Verdict; created_at: string; items: { parah_code: string; twin_step: number | null } | null };
  const rows: LedgerAttempt[] = ((data ?? []) as unknown as R[]).map((r) => ({
    item_id: r.item_id,
    verdict: r.verdict,
    created_at: r.created_at,
    code: r.items?.parah_code ?? "",
    twin_step: r.items?.twin_step ?? null,
  }));
  const codes = [...new Set(rows.map((r) => r.code).filter(Boolean))];
  const { data: types } = codes.length ? await admin.from("types").select("code, name, unit").in("code", codes) : { data: [] };
  const map = new Map(((types ?? []) as { code: string; name: string; unit: string }[]).map((t) => [t.code, { name: t.name, unit: t.unit }]));
  return buildLedger(rows, period, map);
}

export async function reportsOf(period: string): Promise<Report[]> {
  const { data } = await createSupabaseAdmin().from("reports").select("*").eq("kind", "monthly").eq("period", period);
  return (data ?? []) as Report[];
}

export async function reportOf(studentId: string, period: string): Promise<Report | null> {
  const { data } = await createSupabaseAdmin().from("reports").select("*").eq("student_id", studentId).eq("kind", "monthly").eq("period", period).maybeSingle();
  return (data as Report) ?? null;
}

// 학부모 링크 — 보낸 보고서만 열린다.
export async function reportByToken(token: string): Promise<(Report & { name: string }) | null> {
  if (!/^[a-f0-9]{24,64}$/.test(token)) return null;
  const admin = createSupabaseAdmin();
  const { data } = await admin.from("reports").select("*, profiles!reports_student_id_fkey(name)").eq("token", token).eq("status", "sent").maybeSingle();
  if (!data) return null;
  const r = data as unknown as Report & { profiles: { name: string } | null };
  return { ...r, name: r.profiles?.name ?? "" };
}

export { paragraphs } from "./reportText";
