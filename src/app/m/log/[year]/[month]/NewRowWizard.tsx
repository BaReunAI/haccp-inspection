"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Step = "idle" | "extracting" | "review";
type OX = "O" | "X" | "";

type ExtractedFields = {
  product_name?: string | null;
  supplier?: string | null;
  manufacture_date?: string | null;
  expiration_date?: string | null;
  judgment?: "적합" | "부적합" | "불명" | null;
};

type ExtractedResult = {
  fields: ExtractedFields;
  field_confidences: Record<string, number>;
  overall_confidence: number;
  needs_review: boolean;
  job_id?: string;
};

export default function NewRowWizard({
  inspectionLogId,
  nextRowIndex
}: {
  inspectionLogId: string;
  nextRowIndex: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedResult | null>(null);
  const [busy, setBusy] = useState(false);

  // form fields
  const [itemName, setItemName] = useState("");
  const [supplier, setSupplier] = useState("");
  const [quantityKg, setQuantityKg] = useState("");
  const [receiveDate, setReceiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manufactureDate, setManufactureDate] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [vAp, setVAp] = useState<OX>("");
  const [vOdor, setVOdor] = useState<OX>("");
  const [vColor, setVColor] = useState<OX>("");
  const [vClean, setVClean] = useState<OX>("");
  const [vehicleTemp, setVehicleTemp] = useState("상온");
  const [hasTestReport, setHasTestReport] = useState(true);
  const [judgment, setJudgment] = useState<"적합" | "부적합" | "">("");
  const [confirmed, setConfirmed] = useState(false);

  function reset() {
    setStep("idle");
    setPreviewUrl(null);
    setExtractError(null);
    setExtracted(null);
    setItemName("");
    setSupplier("");
    setQuantityKg("");
    setManufactureDate("");
    setExpirationDate("");
    setVAp("");
    setVOdor("");
    setVColor("");
    setVClean("");
    setVehicleTemp("상온");
    setHasTestReport(true);
    setJudgment("");
    setConfirmed(false);
  }

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setPreviewUrl(URL.createObjectURL(f));
    setStep("extracting");
    setExtractError(null);

    try {
      const form = new FormData();
      form.append("file", f);
      form.append("inspection_log_id", inspectionLogId);
      form.append("kind", "test_report");
      const upRes = await fetch("/api/upload", { method: "POST", body: form });
      const up = await upRes.json();
      if (!upRes.ok) throw new Error(up.error ?? "업로드 실패");

      const exRes = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attachment_id: up.attachment_id, document_kind: "test_report" })
      });
      const ex = await exRes.json();
      if (!exRes.ok) throw new Error(ex.error ?? "추출 실패");

      const r = ex.result ?? {};
      const fields: ExtractedFields = r.fields ?? {};
      setExtracted({
        fields,
        field_confidences: r.field_confidences ?? {},
        overall_confidence: r.overall_confidence ?? 0,
        needs_review: r.needs_review ?? true,
        job_id: ex.job?.id
      });
      if (fields.product_name) setItemName(fields.product_name);
      if (fields.supplier) setSupplier(fields.supplier);
      if (fields.manufacture_date) setManufactureDate(fields.manufacture_date);
      if (fields.expiration_date) setExpirationDate(fields.expiration_date);
      if (fields.judgment === "적합" || fields.judgment === "부적합") setJudgment(fields.judgment);

      setStep("review");
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : String(err));
      setStep("review"); // 수동 입력 모드로 진입
    }
  }

  async function save() {
    if (!confirmed) return alert("'본인 확인' 체크가 필요합니다.");
    if (!vAp || !vOdor || !vColor || !vClean) return alert("육안검사 4항목을 모두 선택하세요.");
    if (!judgment) return alert("판정(적합/부적합)을 선택하세요.");

    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("inspection_rows").insert({
        inspection_log_id: inspectionLogId,
        row_index: nextRowIndex,
        receive_date: receiveDate || null,
        item_name: itemName || null,
        supplier: supplier || null,
        quantity_kg: quantityKg ? parseFloat(quantityKg) : null,
        manufacture_date: manufactureDate || null,
        expiration_date: expirationDate || null,
        visual_appearance: vAp,
        visual_odor: vOdor,
        visual_color: vColor,
        visual_cleanliness: vClean,
        vehicle_temp: vehicleTemp,
        has_test_report: hasTestReport,
        judgment,
        ai_extraction_id: extracted?.job_id ?? null,
        ai_confidence: extracted?.overall_confidence ?? null,
        confirmed_by_user: confirmed
      });
      if (error) throw new Error(error.message);
      reset();
      setOpen(false);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-3 text-base font-semibold text-white"
      >
        + 입고 추가
      </button>
    );
  }

  return (
    <div className="mt-4 rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">새 입고 #{nextRowIndex}</h2>
        <button
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="text-xs text-slate-500"
        >
          닫기
        </button>
      </div>

      {step === "idle" && (
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="block text-sm font-medium">
              시험성적서·인증서 사진 (카메라 또는 갤러리)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={onFileSelected}
              className="mt-2 block w-full text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => setStep("review")}
            className="text-xs text-slate-500 underline"
          >
            사진 없이 수동 입력
          </button>
        </div>
      )}

      {step === "extracting" && (
        <div className="mt-4 text-center">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="mx-auto max-h-48 rounded" />
          )}
          <p className="mt-3 animate-pulse text-sm text-slate-600">AI 분석 중...</p>
        </div>
      )}

      {step === "review" && (
        <div className="mt-4 space-y-3">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="mx-auto max-h-32 rounded" />
          )}
          {extractError && (
            <div className="rounded bg-red-50 p-2 text-xs text-red-700">
              ⚠ AI 추출 실패: {extractError}. 아래 항목을 직접 입력하세요.
            </div>
          )}
          {extracted && (
            <div
              className={`rounded p-2 text-xs ${
                extracted.needs_review
                  ? "bg-amber-50 text-amber-800"
                  : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {extracted.needs_review ? "⚠" : "✅"} AI 추출 완료 (전체 신뢰도{" "}
              {Math.round(extracted.overall_confidence * 100)}%) — 원본과 대조 후 수정해 주세요.
            </div>
          )}

          <Field label="입고일" type="date" value={receiveDate} onChange={setReceiveDate} />
          <Field
            label="품명"
            value={itemName}
            onChange={setItemName}
            confidence={extracted?.field_confidences.product_name}
          />
          <Field
            label="입고업체"
            value={supplier}
            onChange={setSupplier}
            confidence={extracted?.field_confidences.supplier}
          />
          <Field
            label="입고량 (kg)"
            type="number"
            value={quantityKg}
            onChange={setQuantityKg}
          />
          <Field
            label="제조일"
            type="date"
            value={manufactureDate}
            onChange={setManufactureDate}
            confidence={extracted?.field_confidences.manufacture_date}
          />
          <Field
            label="유통기한"
            type="date"
            value={expirationDate}
            onChange={setExpirationDate}
            confidence={extracted?.field_confidences.expiration_date}
          />

          <div>
            <span className="block text-sm font-medium">육안검사</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <OXToggle label="성상" value={vAp} onChange={setVAp} />
              <OXToggle label="이미이취" value={vOdor} onChange={setVOdor} />
              <OXToggle label="색택" value={vColor} onChange={setVColor} />
              <OXToggle label="청결상태" value={vClean} onChange={setVClean} />
            </div>
          </div>

          <Field
            label="차량온도"
            value={vehicleTemp}
            onChange={setVehicleTemp}
            placeholder="상온 또는 ℃ 숫자"
          />

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hasTestReport}
              onChange={(e) => setHasTestReport(e.target.checked)}
            />
            시험성적서 첨부됨
          </label>

          <div>
            <span className="block text-sm font-medium">판정</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setJudgment("적합")}
                className={`rounded border px-3 py-3 text-sm font-medium ${
                  judgment === "적합"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-300"
                }`}
              >
                적합
              </button>
              <button
                type="button"
                onClick={() => setJudgment("부적합")}
                className={`rounded border px-3 py-3 text-sm font-medium ${
                  judgment === "부적합" ? "border-red-500 bg-red-50 text-red-800" : "border-slate-300"
                }`}
              >
                부적합
              </button>
            </div>
          </div>

          <label className="mt-2 flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              위 내용을 원본 문서와 대조하여 확인했습니다. (HACCP 규정상 작성자가 최종 책임을 집니다)
            </span>
          </label>

          <button
            type="button"
            onClick={save}
            disabled={busy || !confirmed}
            className="w-full rounded-lg bg-slate-900 px-4 py-3 text-base font-semibold text-white disabled:opacity-50"
          >
            {busy ? "저장 중..." : "저장"}
          </button>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  confidence
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  confidence?: number;
}) {
  const c = confidence;
  const badge =
    c == null ? null : c >= 0.9 ? "🟢" : c >= 0.7 ? "🟡" : "🔴";
  const danger = c != null && c < 0.7;
  return (
    <label className="block">
      <span className="block text-sm font-medium">
        {label}
        {badge && (
          <span className="ml-1 text-xs">
            {badge} {Math.round(c! * 100)}%
          </span>
        )}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`mt-1 block w-full rounded border px-3 py-2 text-sm ${
          danger ? "border-red-300 bg-red-50" : "border-slate-300"
        }`}
      />
    </label>
  );
}

function OXToggle({
  label,
  value,
  onChange
}: {
  label: string;
  value: OX;
  onChange: (v: OX) => void;
}) {
  return (
    <div>
      <span className="block text-xs">{label}</span>
      <div className="mt-1 flex gap-1">
        <button
          type="button"
          onClick={() => onChange("O")}
          className={`flex-1 rounded border px-3 py-2 text-base font-semibold ${
            value === "O"
              ? "border-emerald-500 bg-emerald-50 text-emerald-800"
              : "border-slate-300"
          }`}
        >
          ○
        </button>
        <button
          type="button"
          onClick={() => onChange("X")}
          className={`flex-1 rounded border px-3 py-2 text-base font-semibold ${
            value === "X" ? "border-red-500 bg-red-50 text-red-800" : "border-slate-300"
          }`}
        >
          X
        </button>
      </div>
    </div>
  );
}
