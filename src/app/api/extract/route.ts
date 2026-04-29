import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/require-admin";
import { loadActiveProvider, createProvider } from "@/lib/vision";
import { PROMPT_VERSION } from "@/lib/vision/prompts";
import type { DocumentKind } from "@/lib/vision/types";

export const maxDuration = 60;
export const runtime = "nodejs";

const LOW_CONFIDENCE_THRESHOLD = 0.6;

export async function POST(req: NextRequest) {
  try {
    return await handle(req);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error ? e.stack : undefined;
    console.error("[/api/extract] unhandled exception:", msg, stack);
    return NextResponse.json(
      { error: `서버 오류: ${msg}`, where: "extract.POST" },
      { status: 500 }
    );
  }
}

async function handle(req: NextRequest) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "요청 본문이 JSON이 아닙니다." }, { status: 400 });
  }
  const attachmentId: string | undefined = body?.attachment_id as string | undefined;
  const documentKind: DocumentKind = (body?.document_kind as DocumentKind) ?? "test_report";
  const force: boolean = body?.force === true;

  if (!attachmentId) {
    return NextResponse.json({ error: "attachment_id 필수" }, { status: 400 });
  }

  const admin = createAdminClient();

  // attachment 조회
  const { data: att, error: attErr } = await admin
    .from("attachments")
    .select("id, storage_path, mime_type")
    .eq("id", attachmentId)
    .single();
  if (attErr || !att) return NextResponse.json({ error: "attachment 없음" }, { status: 404 });

  // 캐시: 이미 done 인 job 이 있으면 재사용 (force=false 일 때)
  if (!force) {
    const { data: existing } = await admin
      .from("ai_extraction_jobs")
      .select("*")
      .eq("attachment_id", attachmentId)
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ job: existing, cached: true });
    }
  }

  // 활성 provider 로드
  const cfg = await loadActiveProvider();
  if (!cfg) {
    return NextResponse.json(
      { error: "활성 AI Provider 가 없습니다. /settings/ai 에서 등록 후 활성화하세요." },
      { status: 400 }
    );
  }

  // 파일 다운로드
  const { data: blob, error: dlErr } = await admin.storage.from("attachments").download(att.storage_path);
  if (dlErr || !blob) return NextResponse.json({ error: dlErr?.message ?? "파일 다운로드 실패" }, { status: 500 });
  const buf = Buffer.from(await blob.arrayBuffer());
  const base64 = buf.toString("base64");

  // pending job insert
  const { data: pending, error: pendErr } = await admin
    .from("ai_extraction_jobs")
    .insert({
      attachment_id: attachmentId,
      provider: cfg.provider,
      model_name: cfg.modelName,
      prompt_version: PROMPT_VERSION,
      status: "pending"
    })
    .select("id")
    .single();
  if (pendErr || !pending) return NextResponse.json({ error: pendErr?.message }, { status: 500 });

  try {
    const provider = createProvider(cfg);
    const result = await provider.extract({
      imageBase64: base64,
      mimeType: att.mime_type ?? "image/jpeg",
      documentKind
    });

    const status =
      result.overall_confidence < LOW_CONFIDENCE_THRESHOLD ? "low_confidence" : "done";

    const { data: jobDone } = await admin
      .from("ai_extraction_jobs")
      .update({
        status,
        raw_response: result.raw_response as object,
        parsed_fields: result.fields,
        confidence: result.overall_confidence,
        latency_ms: result.latency_ms,
        token_cost_usd: result.token_cost_usd ?? null
      })
      .eq("id", pending.id)
      .select("*")
      .single();

    // attachment 에 ocr_job_id 연결
    await admin.from("attachments").update({ ocr_job_id: pending.id }).eq("id", attachmentId);

    return NextResponse.json({
      job: jobDone,
      result: {
        fields: result.fields,
        field_confidences: result.field_confidences,
        overall_confidence: result.overall_confidence,
        needs_review: result.needs_review,
        raw_text: result.raw_text,
        latency_ms: result.latency_ms
      },
      cached: false
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await admin
      .from("ai_extraction_jobs")
      .update({ status: "failed", error_message: msg })
      .eq("id", pending.id);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
