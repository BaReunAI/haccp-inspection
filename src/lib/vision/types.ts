// Vision Provider 공통 인터페이스
// 모든 provider 어댑터는 이 인터페이스를 만족해야 한다.

export type ProviderKind =
  | "claude"
  | "openai"
  | "gemini"
  | "nvidia-nemotron"
  | "nvidia-nemoretriever";

export type DocumentKind = "test_report" | "haccp_cert" | "inbound_form" | "other";

export type ExtractionTest = {
  item: string;
  spec: string;
  result: string;
  pass: "O" | "X" | "?";
};

export type ExtractionFields = {
  product_name?: string | null;
  manufacture_lot?: string | null;
  manufacture_date?: string | null; // YYYY-MM-DD
  expiration_date?: string | null;
  supplier?: string | null;
  judgment?: "적합" | "부적합" | "불명" | null;
  tests?: ExtractionTest[];
};

export type ExtractionResult = {
  fields: ExtractionFields;
  field_confidences: Record<string, number>;
  overall_confidence: number; // 0~1
  needs_review: boolean;
  raw_text?: string; // OCR provider 인 경우 원본 텍스트
  raw_response?: unknown; // 원본 응답 (감사용)
  latency_ms: number;
  token_cost_usd?: number;
};

export type VisionProviderConfig = {
  provider: ProviderKind;
  modelName: string;
  apiKey: string; // 복호화된 평문
  baseUrl?: string;
  ocrMode: "direct" | "ocr-then-llm";
  pairedLlm?: VisionProviderConfig; // ocr-then-llm 인 경우 후처리 LLM
};

export interface VisionProvider {
  extract(input: { imageBase64: string; mimeType: string; documentKind: DocumentKind }): Promise<ExtractionResult>;
}
