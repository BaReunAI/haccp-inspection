import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createProvider, PROVIDER_LABELS } from "@/lib/vision";
import { decryptKey } from "@/lib/crypto/envelope";
import type { ProviderKind, VisionProviderConfig, DocumentKind } from "@/lib/vision/types";
import { PROMPT_VERSION } from "@/lib/vision/prompts";

type CompareRow = {
  config_id: string;
  provider: ProviderKind;
  provider_label: string;
  model_name: string;
  display_name: string | null;
  ok: boolean;
  fields?: Record<string, unknown>;
  field_confidences?: Record<string, number>;
  overall_confidence?: number;
  needs_review?: boolean;
  raw_text?: string;
  latency_ms?: number;
  token_cost_usd?: number | null;
  error?: string;
};

// 등록된 모든 provider 로 같은 attachment 를 동시 호출하여 정확도/지연/비용 비교.
// body: { attachment_id, document_kind?, save_jobs?: boolean }
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }

  const body = await req.json();
  const attachmentId: string | undefined = body?.attachment_id;
  const documentKind: DocumentKind = body?.document_kind ?? "test_report";
  const saveJobs: boolean = body?.save_jobs === true;
  if (!attachmentId) return NextResponse.json({ error: "attachment_id 필수" }, { status: 400 });

  const admin = createAdminClient();

  // attachment + 파일 다운로드
  const { data: att } = await admin
    .from("attachments")
    .select("id, storage_path, mime_type")
    .eq("id", attachmentId)
    .single();
  if (!att) return NextResponse.json({ error: "attachment 없음" }, { status: 404 });

  const { data: blob, error: dlErr } = await admin.storage.from("attachments").download(att.storage_path);
  if (dlErr || !blob) return NextResponse.json({ error: dlErr?.message ?? "다운로드 실패" }, { status: 500 });
  const buf = Buffer.from(await blob.arrayBuffer());
  const base64 = buf.toString("base64");

  // 모든 provider 가져오기 (paired_llm 으로 등록된 LLM 도 포함)
  const { data: rows } = await admin
    .from("ai_provider_configs")
    .select("*")
    .order("provider", { ascending: true });

  if (!rows || rows.length === 0) {
    return NextResponse.json({ error: "등록된 provider 가 없습니다." }, { status: 400 });
  }

  // paired LLM 매핑 (id → row)
  const byId = new Map(rows.map((r) => [r.id as string, r]));

  // 모든 provider 병렬 호출. NVIDIA OCR 은 paired LLM 이 있어야만 의미있음 (없으면 skip).
  const results = await Promise.all(
    rows.map(async (r): Promise<CompareRow> => {
      const base = {
        config_id: r.id as string,
        provider: r.provider as ProviderKind,
        provider_label: PROVIDER_LABELS[r.provider as ProviderKind] ?? r.provider,
        model_name: r.model_name as string,
        display_name: (r.display_name as string | null) ?? null
      };
      try {
        const apiKey = decryptKey({
          ciphertext: r.api_key_encrypted,
          iv: r.api_key_iv,
          tag: r.api_key_tag
        });

        const cfg: VisionProviderConfig = {
          provider: r.provider as ProviderKind,
          modelName: r.model_name as string,
          apiKey,
          baseUrl: (r.base_url as string | null) ?? undefined,
          ocrMode: r.ocr_mode as "direct" | "ocr-then-llm",
          pairedLlm: undefined
        };

        if (cfg.ocrMode === "ocr-then-llm" && r.paired_llm_provider_id) {
          const pair = byId.get(r.paired_llm_provider_id as string);
          if (pair) {
            cfg.pairedLlm = {
              provider: pair.provider as ProviderKind,
              modelName: pair.model_name as string,
              apiKey: decryptKey({
                ciphertext: pair.api_key_encrypted,
                iv: pair.api_key_iv,
                tag: pair.api_key_tag
              }),
              baseUrl: (pair.base_url as string | null) ?? undefined,
              ocrMode: "direct"
            };
          }
        }

        const provider = createProvider(cfg);
        const out = await provider.extract({
          imageBase64: base64,
          mimeType: att.mime_type ?? "image/jpeg",
          documentKind
        });

        if (saveJobs) {
          await admin.from("ai_extraction_jobs").insert({
            attachment_id: attachmentId,
            provider: cfg.provider,
            model_name: cfg.modelName,
            prompt_version: PROMPT_VERSION,
            status: out.overall_confidence < 0.6 ? "low_confidence" : "done",
            parsed_fields: out.fields,
            confidence: out.overall_confidence,
            latency_ms: out.latency_ms,
            token_cost_usd: out.token_cost_usd ?? null,
            raw_response: out.raw_response as object
          });
        }

        return {
          ...base,
          ok: true,
          fields: out.fields as Record<string, unknown>,
          field_confidences: out.field_confidences,
          overall_confidence: out.overall_confidence,
          needs_review: out.needs_review,
          raw_text: out.raw_text,
          latency_ms: out.latency_ms,
          token_cost_usd: out.token_cost_usd ?? null
        };
      } catch (e) {
        return { ...base, ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    })
  );

  return NextResponse.json({ results, attachment_id: attachmentId });
}
