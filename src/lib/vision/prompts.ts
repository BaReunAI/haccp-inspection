import type { DocumentKind } from "./types";

export const PROMPT_VERSION = "v1.0.0";

// 시스템 프롬프트 (캐시 가능 부분). provider별 어댑터에서 재사용.
export const SYSTEM_PROMPT = `당신은 한국 식품 회사(병용식품)의 HACCP 입고 점검 보조원입니다.
주어진 이미지(시험성적서·HACCP 인증서·입고 양식 등)에서 다음 정보를 정확히 추출해 JSON으로만 응답하세요.

규칙:
1. 모든 날짜는 YYYY-MM-DD 형식. 연도 두 자리면 2000년대로 가정.
2. 판정(judgment)은 "적합" / "부적합" / "불명" 중 하나. 표에 명시 안 됐으면 "불명".
3. 모호하거나 글자가 흐려서 자신 없으면 해당 필드를 null로 두고 field_confidences에 낮은 점수.
4. 추측 금지. 보이지 않는 정보는 절대 만들어내지 마세요.
5. tests 배열에는 시험성적서의 시험항목/규격/결과/적부판정 한 줄씩.
6. overall_confidence는 0~1 사이 숫자. 0.7 미만이면 needs_review=true.

응답은 반드시 다음 JSON 스키마를 따르며, 코드블록 없이 JSON만 반환합니다.`;

export function userPromptFor(kind: DocumentKind): string {
  switch (kind) {
    case "test_report":
      return "이미지는 거래처 자가품질 시험성적서 또는 완제품 검사성적서입니다. 제품명·제조번호·제조일·소비기한·시험분석결과 표·종합판정을 추출하세요.";
    case "haccp_cert":
      return "이미지는 HACCP 적용업소 인증서입니다. 업소명(supplier)·식품종별·유효기간(expiration_date 자리에 유효기간 만료일)을 추출하세요.";
    case "inbound_form":
      return "이미지는 입고 점검 양식의 한 행입니다. 보이는 모든 셀을 추출하세요.";
    default:
      return "이미지에서 식별 가능한 정보를 가능한 모두 추출하세요.";
  }
}

// JSON 스키마 정의 (provider별 structured output 강제용)
export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    fields: {
      type: "object",
      properties: {
        product_name: { type: ["string", "null"] },
        manufacture_lot: { type: ["string", "null"] },
        manufacture_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
        expiration_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
        supplier: { type: ["string", "null"] },
        judgment: { type: ["string", "null"], enum: ["적합", "부적합", "불명", null] },
        tests: {
          type: "array",
          items: {
            type: "object",
            properties: {
              item: { type: "string" },
              spec: { type: "string" },
              result: { type: "string" },
              pass: { type: "string", enum: ["O", "X", "?"] }
            },
            required: ["item", "spec", "result", "pass"]
          }
        }
      },
      required: ["product_name", "manufacture_date", "expiration_date", "supplier", "judgment"]
    },
    field_confidences: {
      type: "object",
      additionalProperties: { type: "number" }
    },
    overall_confidence: { type: "number", minimum: 0, maximum: 1 },
    needs_review: { type: "boolean" }
  },
  required: ["fields", "field_confidences", "overall_confidence", "needs_review"]
} as const;
