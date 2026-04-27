import { GoogleGenAI, Type } from "@google/genai";
import type { VisionProvider, VisionProviderConfig, ExtractionResult, DocumentKind } from "../types";
import { SYSTEM_PROMPT, userPromptFor, PROMPT_VERSION } from "../prompts";

// Gemini는 JSON Schema 변환이 까다로워 직접 작성 (Type 열거형 사용)
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    fields: {
      type: Type.OBJECT,
      properties: {
        product_name: { type: Type.STRING, nullable: true },
        manufacture_lot: { type: Type.STRING, nullable: true },
        manufacture_date: { type: Type.STRING, nullable: true },
        expiration_date: { type: Type.STRING, nullable: true },
        supplier: { type: Type.STRING, nullable: true },
        judgment: { type: Type.STRING, nullable: true, enum: ["적합", "부적합", "불명"] },
        tests: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              item: { type: Type.STRING },
              spec: { type: Type.STRING },
              result: { type: Type.STRING },
              pass: { type: Type.STRING, enum: ["O", "X", "?"] }
            },
            required: ["item", "spec", "result", "pass"]
          }
        }
      }
    },
    field_confidences: {
      type: Type.OBJECT,
      properties: {}
    },
    overall_confidence: { type: Type.NUMBER },
    needs_review: { type: Type.BOOLEAN }
  },
  required: ["fields", "field_confidences", "overall_confidence", "needs_review"]
};

export class GeminiVisionProvider implements VisionProvider {
  constructor(private cfg: VisionProviderConfig) {}

  async extract(input: { imageBase64: string; mimeType: string; documentKind: DocumentKind }): Promise<ExtractionResult> {
    const client = new GoogleGenAI({ apiKey: this.cfg.apiKey });
    const t0 = Date.now();

    const resp = await client.models.generateContent({
      model: this.cfg.modelName,
      contents: [
        {
          role: "user",
          parts: [
            { text: userPromptFor(input.documentKind) },
            { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } }
          ]
        }
      ],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema
      }
    });

    const latency = Date.now() - t0;
    const text = resp.text ?? "";
    if (!text) throw new Error("Gemini 응답이 비어있습니다.");
    const parsed = JSON.parse(text);

    return {
      fields: parsed.fields ?? {},
      field_confidences: parsed.field_confidences ?? {},
      overall_confidence: parsed.overall_confidence ?? 0,
      needs_review: parsed.needs_review ?? true,
      raw_response: {
        model: resp.modelVersion,
        usage: resp.usageMetadata,
        prompt_version: PROMPT_VERSION
      },
      latency_ms: latency,
      token_cost_usd: estimateCost(
        resp.usageMetadata?.promptTokenCount,
        resp.usageMetadata?.candidatesTokenCount,
        this.cfg.modelName
      )
    };
  }
}

function estimateCost(input?: number, output?: number, model?: string): number | undefined {
  if (input == null || output == null) return undefined;
  const prices: Record<string, [number, number]> = {
    "gemini-2.5-flash": [0.075, 0.3],
    "gemini-2.5-pro": [1.25, 5]
  };
  const m = Object.keys(prices).find((k) => model?.includes(k));
  if (!m) return undefined;
  const [pIn, pOut] = prices[m];
  return (input * pIn + output * pOut) / 1_000_000;
}
