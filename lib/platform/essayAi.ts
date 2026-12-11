import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { parseSteps, joinScores } from "./essay";
import { solutionsFor } from "./solutionData";
import { SCHEMA, SYSTEM, itemText, mediaType, readResult } from "./essayAiPrompt";

// Claude 1차 채점. 서술형 학습지의 풀이 사진이 올라온 뒤(응답을 보낸 다음) 서버에서 한 번 부른다.
// 결과는 essay_ai 에만 적는다. 학생이 보는 판정(attempts.verdict)은 건드리지 않는다 — 선생님이 확정한다.
// 키(ANTHROPIC_API_KEY)가 없으면 부르지 않고 'off'로 적는다. 모델은 PARAH_GRADING_MODEL 로 바꿀 수 있다.

export const gradingModel = () => process.env.PARAH_GRADING_MODEL?.trim() || "claude-opus-5-5";

type Row = { status: string; verdict?: string | null; step_scores?: string; score?: number | null; read_answer?: string; note?: string; model?: string; input_tokens?: number | null; output_tokens?: number | null };

async function save(attemptId: number, row: Row) {
  // 표가 아직 없으면(SQL 실행 전) 조용히 넘어간다.
  await createSupabaseAdmin().from("essay_ai").upsert({ attempt_id: attemptId, ...row, created_at: new Date().toISOString() }, { onConflict: "attempt_id" });
}

export async function firstPass(attemptId: number): Promise<void> {
  try {
    if (!process.env.ANTHROPIC_API_KEY) return save(attemptId, { status: "off" });
    const admin = createSupabaseAdmin();
    const { data: a } = await admin.from("attempts").select("item_id, submitted, photo_path, items(step_points)").eq("id", attemptId).maybeSingle();
    if (!a?.photo_path) return;
    const itemId = a.item_id as string;
    const steps = parseSteps((a as unknown as { items: { step_points: string } | null }).items?.step_points);
    const [{ data: body }, { data: key }, sols, photo] = await Promise.all([
      admin.from("item_bodies").select("body").eq("item_id", itemId).maybeSingle(),
      admin.from("item_answers").select("answer").eq("item_id", itemId).maybeSingle(),
      solutionsFor([itemId], "teacher"),
      admin.storage.from("answer-photos").download(a.photo_path as string),
    ]);
    if (!photo.data) return save(attemptId, { status: "failed", note: "풀이 사진을 내려받지 못했습니다." });
    const image = Buffer.from(await photo.data.arrayBuffer()).toString("base64");

    const client = new Anthropic();
    const model = gradingModel();
    const res = await client.beta.messages.create({
      model,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType(a.photo_path as string), data: image } },
            {
              type: "text",
              text: itemText({ body: (body?.body as string) ?? null, answer: (key?.answer as string) ?? "", steps, teacherSol: sols.get(itemId) ?? null, submitted: (a.submitted as string) ?? "" }),
            },
          ],
        },
      ],
    });
    const usage = { model: res.model, input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens };
    if (res.stop_reason === "refusal") return save(attemptId, { status: "refused", note: "Claude가 이 사진의 채점을 사양했습니다.", ...usage });
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const out = readResult(text, steps);
    if (!out) return save(attemptId, { status: "failed", note: res.stop_reason === "max_tokens" ? "답이 길어 끝까지 받지 못했습니다." : "답을 읽지 못했습니다.", ...usage });
    return save(attemptId, {
      status: "done",
      verdict: out.verdict,
      step_scores: out.stepScores.length ? joinScores(out.stepScores) : "",
      score: out.score,
      read_answer: out.readAnswer,
      note: out.note,
      ...usage,
    });
  } catch (e) {
    const why =
      e instanceof Anthropic.AuthenticationError ? "API 키가 맞지 않습니다."
      : e instanceof Anthropic.RateLimitError ? "요청이 몰려 잠시 막혔습니다."
      : e instanceof Anthropic.APIError ? `Claude 호출이 실패했습니다(${e.status ?? "연결"}).`
      : "Claude 호출 중 오류가 났습니다.";
    await save(attemptId, { status: "failed", note: why }).catch(() => {});
  }
}

export type AiNote = { status: string; verdict: string | null; stepScores: number[]; score: number | null; readAnswer: string; note: string; model: string };

// 채점함에서 읽는다(선생님 화면만).
export async function aiNoteFor(attemptId: number): Promise<AiNote | null> {
  const { data, error } = await createSupabaseAdmin().from("essay_ai").select("status, verdict, step_scores, score, read_answer, note, model").eq("attempt_id", attemptId).maybeSingle();
  if (error || !data) return null;
  return {
    status: data.status as string,
    verdict: (data.verdict as string | null) ?? null,
    stepScores: ((data.step_scores as string) || "").split("·").filter(Boolean).map(Number),
    score: (data.score as number | null) ?? null,
    readAnswer: (data.read_answer as string) ?? "",
    note: (data.note as string) ?? "",
    model: (data.model as string) ?? "",
  };
}
