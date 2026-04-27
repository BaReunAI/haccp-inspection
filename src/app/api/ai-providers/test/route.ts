import { NextResponse, type NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import type { ProviderKind } from "@/lib/vision/types";

// 저장 전 또는 등록된 provider 의 API 키/모델 동작 확인 (text-only ping).
// body: { provider, model_name, api_key, base_url? }  또는  { id }  (둘 중 하나)
export async function POST(req: NextRequest) {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }
  const body = await req.json();
  let provider: ProviderKind, modelName: string, apiKey: string, baseUrl: string | undefined;

  if (body.id) {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("ai_provider_configs")
      .select("provider, model_name, api_key_encrypted, api_key_iv, api_key_tag, base_url")
      .eq("id", body.id)
      .single();
    if (error || !data) return NextResponse.json({ error: "provider 없음" }, { status: 404 });
    const { decryptKey } = await import("@/lib/crypto/envelope");
    apiKey = decryptKey({ ciphertext: data.api_key_encrypted, iv: data.api_key_iv, tag: data.api_key_tag });
    provider = data.provider as ProviderKind;
    modelName = data.model_name;
    baseUrl = data.base_url ?? undefined;
  } else {
    provider = body.provider;
    modelName = body.model_name;
    apiKey = body.api_key;
    baseUrl = body.base_url;
  }

  if (!provider || !modelName || !apiKey) {
    return NextResponse.json({ error: "provider/model_name/api_key 필수" }, { status: 400 });
  }

  const t0 = Date.now();
  let result: { ok: boolean; echo?: string; error?: string };
  try {
    if (provider === "claude") {
      const client = new Anthropic({ apiKey });
      const r = await client.messages.create({
        model: modelName,
        max_tokens: 50,
        messages: [{ role: "user", content: "단순 응답 검증입니다. 'OK' 라고만 답하세요." }]
      });
      const text = r.content.find((c) => c.type === "text");
      result = { ok: true, echo: text && text.type === "text" ? text.text : "(응답 OK)" };
    } else if (provider === "openai" || provider === "nvidia-nemotron" || provider === "nvidia-nemoretriever") {
      const client = new OpenAI({
        apiKey,
        baseURL: baseUrl ?? (provider !== "openai" ? "https://integrate.api.nvidia.com/v1" : undefined)
      });
      const r = await client.chat.completions.create({
        model: modelName,
        max_tokens: 50,
        messages: [{ role: "user", content: "단순 응답 검증입니다. 'OK' 라고만 답하세요." }]
      });
      result = { ok: true, echo: r.choices[0]?.message?.content ?? "(응답 OK)" };
    } else if (provider === "gemini") {
      const client = new GoogleGenAI({ apiKey });
      const r = await client.models.generateContent({
        model: modelName,
        contents: [{ role: "user", parts: [{ text: "단순 응답 검증입니다. 'OK' 라고만 답하세요." }] }]
      });
      result = { ok: true, echo: r.text ?? "(응답 OK)" };
    } else {
      result = { ok: false, error: `지원하지 않는 provider: ${provider}` };
    }
  } catch (e) {
    result = { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  const latency = Date.now() - t0;

  // 등록된 provider 라면 last_tested 업데이트
  if (body.id) {
    const admin = createAdminClient();
    await admin
      .from("ai_provider_configs")
      .update({
        last_tested_at: new Date().toISOString(),
        last_test_result: result.ok ? `ok (${latency}ms)` : `fail: ${result.error}`
      })
      .eq("id", body.id);
  }

  return NextResponse.json({ ...result, latency_ms: latency, tested_by: me.display_name });
}
