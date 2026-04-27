import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import type { VisionProvider, VisionProviderConfig, ExtractionResult, DocumentKind } from "../types";
import { SYSTEM_PROMPT, userPromptFor, EXTRACTION_JSON_SCHEMA, PROMPT_VERSION } from "../prompts";

// NVIDIA Nemotron-OCR-v1 / Nemoretriever-OCR-v1 통합 어댑터.
// 두 모델 모두 build.nvidia.com NIM의 OpenAI 호환 endpoint로 호출.
// OCR로 텍스트 추출 → 페어 LLM(Claude/OpenAI/Gemini)으로 JSON 필드 매핑 (2단계).

const OCR_INSTRUCTION = "이 이미지의 모든 텍스트를 마크다운 표 형식 그대로 추출하세요. 표/도장/날짜·숫자를 빠뜨리지 말고, 표는 markdown 표로 보존하세요.";

export class NvidiaOcrProvider implements VisionProvider {
  constructor(private cfg: VisionProviderConfig) {}

  async extract(input: { imageBase64: string; mimeType: string; documentKind: DocumentKind }): Promise<ExtractionResult> {
    const t0 = Date.now();

    // 1) NVIDIA NIM OCR 호출 (OpenAI 호환)
    const ocrClient = new OpenAI({
      apiKey: this.cfg.apiKey,
      baseURL: this.cfg.baseUrl ?? "https://integrate.api.nvidia.com/v1"
    });
    const ocrResp = await ocrClient.chat.completions.create({
      model: this.cfg.modelName,
      temperature: 0,
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: OCR_INSTRUCTION },
            { type: "image_url", image_url: { url: `data:${input.mimeType};base64,${input.imageBase64}` } }
          ]
        }
      ]
    });
    const ocrText = ocrResp.choices[0]?.message?.content ?? "";
    if (!ocrText) {
      throw new Error("NVIDIA OCR 응답이 비어있습니다.");
    }

    // 2) ocr-then-llm 모드 → 페어 LLM 으로 필드 매핑
    if (this.cfg.ocrMode === "ocr-then-llm" && this.cfg.pairedLlm) {
      const fieldsResult = await postProcessWithLlm(this.cfg.pairedLlm, ocrText, input.documentKind);
      return {
        ...fieldsResult,
        raw_text: ocrText,
        latency_ms: Date.now() - t0,
        raw_response: { ocr_model: this.cfg.modelName, prompt_version: PROMPT_VERSION, ...fieldsResult.raw_response as object }
      };
    }

    // ocr-only 모드 → 텍스트만 보관, 필드는 사용자가 수기 매핑
    return {
      fields: {},
      field_confidences: {},
      overall_confidence: 0,
      needs_review: true,
      raw_text: ocrText,
      raw_response: { ocr_model: this.cfg.modelName, prompt_version: PROMPT_VERSION },
      latency_ms: Date.now() - t0
    };
  }
}

// 페어 LLM 후처리: OCR 텍스트 + 우리 스키마로 JSON 추출
async function postProcessWithLlm(
  llm: VisionProviderConfig,
  ocrText: string,
  documentKind: DocumentKind
): Promise<Omit<ExtractionResult, "latency_ms" | "raw_text">> {
  const userPrompt = `${userPromptFor(documentKind)}\n\n다음은 OCR로 추출한 원본 텍스트입니다:\n\n---\n${ocrText}\n---\n\n위 텍스트만 근거로 JSON을 만드세요. 보이지 않는 정보는 절대 추측하지 마세요.`;

  if (llm.provider === "claude") {
    const client = new Anthropic({ apiKey: llm.apiKey });
    const resp = await client.messages.create({
      model: llm.modelName,
      max_tokens: 1500,
      temperature: 0,
      system: SYSTEM_PROMPT,
      tools: [
        {
          name: "extract_haccp_fields",
          description: "OCR 텍스트에서 HACCP 필드 추출",
          input_schema: EXTRACTION_JSON_SCHEMA as unknown as Anthropic.Tool["input_schema"]
        }
      ],
      tool_choice: { type: "tool", name: "extract_haccp_fields" },
      messages: [{ role: "user", content: userPrompt }]
    });
    const toolUse = resp.content.find((c) => c.type === "tool_use");
    if (!toolUse || toolUse.type !== "tool_use") throw new Error("Paired Claude 응답 없음");
    const parsed = toolUse.input as Record<string, unknown>;
    return {
      fields: (parsed.fields as ExtractionResult["fields"]) ?? {},
      field_confidences: (parsed.field_confidences as Record<string, number>) ?? {},
      overall_confidence: (parsed.overall_confidence as number) ?? 0,
      needs_review: (parsed.needs_review as boolean) ?? true,
      raw_response: { paired_model: resp.model, paired_usage: resp.usage }
    };
  }

  if (llm.provider === "openai") {
    const client = new OpenAI({ apiKey: llm.apiKey, baseURL: llm.baseUrl });
    const resp = await client.chat.completions.create({
      model: llm.modelName,
      temperature: 0,
      max_tokens: 1500,
      tool_choice: { type: "function", function: { name: "extract_haccp_fields" } },
      tools: [
        {
          type: "function",
          function: {
            name: "extract_haccp_fields",
            description: "OCR 텍스트에서 HACCP 필드 추출",
            parameters: EXTRACTION_JSON_SCHEMA as Record<string, unknown>
          }
        }
      ],
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ]
    });
    const call = resp.choices[0]?.message?.tool_calls?.[0];
    if (!call || call.type !== "function") throw new Error("Paired OpenAI 응답 없음");
    const parsed = JSON.parse(call.function.arguments);
    return {
      fields: parsed.fields ?? {},
      field_confidences: parsed.field_confidences ?? {},
      overall_confidence: parsed.overall_confidence ?? 0,
      needs_review: parsed.needs_review ?? true,
      raw_response: { paired_model: resp.model, paired_usage: resp.usage }
    };
  }

  if (llm.provider === "gemini") {
    const client = new GoogleGenAI({ apiKey: llm.apiKey });
    const resp = await client.models.generateContent({
      model: llm.modelName,
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0,
        responseMimeType: "application/json"
      }
    });
    const parsed = JSON.parse(resp.text ?? "{}");
    return {
      fields: parsed.fields ?? {},
      field_confidences: parsed.field_confidences ?? {},
      overall_confidence: parsed.overall_confidence ?? 0,
      needs_review: parsed.needs_review ?? true,
      raw_response: { paired_model: resp.modelVersion, paired_usage: resp.usageMetadata }
    };
  }

  throw new Error(`페어 LLM은 claude/openai/gemini 중 하나여야 합니다. 받은 값: ${llm.provider}`);
}
