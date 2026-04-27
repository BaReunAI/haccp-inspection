import Anthropic from "@anthropic-ai/sdk";
import type { VisionProvider, VisionProviderConfig, ExtractionResult, DocumentKind } from "../types";
import { SYSTEM_PROMPT, userPromptFor, EXTRACTION_JSON_SCHEMA, PROMPT_VERSION } from "../prompts";

export class ClaudeVisionProvider implements VisionProvider {
  constructor(private cfg: VisionProviderConfig) {}

  async extract(input: { imageBase64: string; mimeType: string; documentKind: DocumentKind }): Promise<ExtractionResult> {
    const client = new Anthropic({ apiKey: this.cfg.apiKey });
    const t0 = Date.now();

    const resp = await client.messages.create({
      model: this.cfg.modelName,
      max_tokens: 1500,
      temperature: 0,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" }
        }
      ],
      tools: [
        {
          name: "extract_haccp_fields",
          description: "이미지에서 HACCP 입고 점검에 필요한 필드를 추출",
          input_schema: EXTRACTION_JSON_SCHEMA as unknown as Anthropic.Tool["input_schema"]
        }
      ],
      tool_choice: { type: "tool", name: "extract_haccp_fields" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: input.mimeType as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
                data: input.imageBase64
              }
            },
            { type: "text", text: userPromptFor(input.documentKind) }
          ]
        }
      ]
    });

    const latency = Date.now() - t0;
    const toolUse = resp.content.find((c) => c.type === "tool_use");
    if (!toolUse || toolUse.type !== "tool_use") {
      throw new Error("Claude tool_use 응답이 없습니다.");
    }
    const parsed = toolUse.input as ExtractionResult["fields"] extends infer F
      ? { fields: F; field_confidences: Record<string, number>; overall_confidence: number; needs_review: boolean }
      : never;

    return {
      fields: parsed.fields ?? {},
      field_confidences: parsed.field_confidences ?? {},
      overall_confidence: parsed.overall_confidence ?? 0,
      needs_review: parsed.needs_review ?? true,
      raw_response: { id: resp.id, model: resp.model, usage: resp.usage, prompt_version: PROMPT_VERSION },
      latency_ms: latency,
      token_cost_usd: estimateCost(resp.usage?.input_tokens, resp.usage?.output_tokens, this.cfg.modelName)
    };
  }
}

function estimateCost(input?: number, output?: number, model?: string): number | undefined {
  if (input == null || output == null) return undefined;
  // 대략치 (USD per 1M tokens). 정확한 가격은 Anthropic 공식 문서 참조.
  const prices: Record<string, [number, number]> = {
    "claude-haiku-4-5": [1, 5],
    "claude-sonnet-4-5": [3, 15],
    "claude-sonnet-4-7": [3, 15],
    "claude-opus-4-5": [15, 75]
  };
  const m = Object.keys(prices).find((k) => model?.includes(k));
  if (!m) return undefined;
  const [pIn, pOut] = prices[m];
  return (input * pIn + output * pOut) / 1_000_000;
}
