import type { VisionProvider, VisionProviderConfig, ProviderKind } from "./types";
import { ClaudeVisionProvider } from "./providers/claude";
import { OpenAIVisionProvider } from "./providers/openai";
import { GeminiVisionProvider } from "./providers/gemini";
import { NvidiaOcrProvider } from "./providers/nvidia-ocr";
import { decryptKey, type EncryptedKey } from "@/lib/crypto/envelope";
import { createAdminClient } from "@/lib/supabase/admin";

export function createProvider(cfg: VisionProviderConfig): VisionProvider {
  switch (cfg.provider) {
    case "claude":
      return new ClaudeVisionProvider(cfg);
    case "openai":
      return new OpenAIVisionProvider(cfg);
    case "gemini":
      return new GeminiVisionProvider(cfg);
    case "nvidia-nemotron":
    case "nvidia-nemoretriever":
      return new NvidiaOcrProvider(cfg);
  }
}

export const PROVIDER_LABELS: Record<ProviderKind, string> = {
  claude: "Anthropic Claude",
  openai: "OpenAI",
  gemini: "Google Gemini",
  "nvidia-nemotron": "NVIDIA Nemotron-OCR",
  "nvidia-nemoretriever": "NVIDIA Nemoretriever-OCR"
};

export const PROVIDER_DEFAULT_MODELS: Record<ProviderKind, string[]> = {
  claude: ["claude-haiku-4-5", "claude-sonnet-4-5", "claude-sonnet-4-7", "claude-opus-4-5"],
  openai: ["gpt-4o-mini", "gpt-4o"],
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro"],
  "nvidia-nemotron": ["nvidia/nemotron-ocr-v1"],
  "nvidia-nemoretriever": ["nvidia/nemoretriever-ocr-v1"]
};

// DB row → VisionProviderConfig (키 복호화 + 페어 LLM 재귀)
type ProviderRow = {
  id: string;
  provider: ProviderKind;
  model_name: string;
  api_key_encrypted: string;
  api_key_iv: string;
  api_key_tag: string;
  base_url: string | null;
  ocr_mode: "direct" | "ocr-then-llm";
  paired_llm_provider_id: string | null;
};

export async function loadActiveProvider(): Promise<VisionProviderConfig | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ai_provider_configs")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();
  if (error || !data) return null;
  return rowToConfig(data as ProviderRow, admin);
}

async function rowToConfig(row: ProviderRow, admin: ReturnType<typeof createAdminClient>): Promise<VisionProviderConfig> {
  const apiKey = decryptKey({
    ciphertext: row.api_key_encrypted,
    iv: row.api_key_iv,
    tag: row.api_key_tag
  } as EncryptedKey);

  let pairedLlm: VisionProviderConfig | undefined;
  if (row.ocr_mode === "ocr-then-llm" && row.paired_llm_provider_id) {
    const { data: pairRow } = await admin
      .from("ai_provider_configs")
      .select("*")
      .eq("id", row.paired_llm_provider_id)
      .maybeSingle();
    if (pairRow) {
      pairedLlm = await rowToConfig(pairRow as ProviderRow, admin);
    }
  }

  return {
    provider: row.provider,
    modelName: row.model_name,
    apiKey,
    baseUrl: row.base_url ?? undefined,
    ocrMode: row.ocr_mode,
    pairedLlm
  };
}
