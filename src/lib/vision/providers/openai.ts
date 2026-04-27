import OpenAI from "openai";
import type { VisionProvider, VisionProviderConfig, ExtractionResult, DocumentKind } from "../types";
import { SYSTEM_PROMPT, userPromptFor, EXTRACTION_JSON_SCHEMA, PROMPT_VERSION } from "../prompts";

export class OpenAIVisionProvider implements VisionProvider {
  constructor(private cfg: VisionProviderConfig) {}

  async extract(input: { imageBase64: string; mimeType: string; documentKind: DocumentKind }): Promise<ExtractionResult> {
    const client = new OpenAI({ apiKey: this.cfg.apiKey, baseURL: this.cfg.baseUrl });
    const t0 = Date.now();

    const resp = await client.chat.completions.create({
      model: this.cfg.modelName,
      temperature: 0,
      max_tokens: 1500,
      tool_choice: { type: "function", function: { name: "extract_haccp_fields" } },
      tools: [
        {
          type: "function",
          function: {
            name: "extract_haccp_fields",
            description: "이미지에서 HACCP 입고 점검에 필요한 필드를 추출",
            parameters: EXTRACTION_JSON_SCHEMA as Record<string, unknown>
          }
        }
      ],
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: userPromptFor(input.documentKind) },
            {
              type: "image_url",
              image_url: { url: `data:${input.mimeType};base64,${input.imageBase64}` }
            }
          ]
        }
      ]
    });

    const latency = Date.now() - t0;
    const call = resp.choices[0]?.message?.tool_calls?.[0];
    if (!call || call.type !== "function") {
      throw new Error("OpenAI function_call 응답이 없습니다.");
    }
    const parsed = JSON.parse(call.function.arguments);

    return {
      fields: parsed.fields ?? {},
      field_confidences: parsed.field_confidences ?? {},
      overall_confidence: parsed.overall_confidence ?? 0,
      needs_review: parsed.needs_review ?? true,
      raw_response: { id: resp.id, model: resp.model, usage: resp.usage, prompt_version: PROMPT_VERSION },
      latency_ms: latency,
      token_cost_usd: estimateCost(resp.usage?.prompt_tokens, resp.usage?.completion_tokens, this.cfg.modelName)
    };
  }
}

function estimateCost(input?: number, output?: number, model?: string): number | undefined {
  if (input == null || output == null) return undefined;
  const prices: Record<string, [number, number]> = {
    "gpt-4o-mini": [0.15, 0.6],
    "gpt-4o": [2.5, 10]
  };
  const m = Object.keys(prices).find((k) => model?.includes(k));
  if (!m) return undefined;
  const [pIn, pOut] = prices[m];
  return (input * pIn + output * pOut) / 1_000_000;
}
