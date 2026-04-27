"use client";

import { useState } from "react";

type CompareRow = {
  config_id: string;
  provider: string;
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

const TARGET_FIELDS = [
  ["product_name", "품명"],
  ["supplier", "입고업체"],
  ["manufacture_date", "제조일"],
  ["expiration_date", "유통기한"],
  ["judgment", "판정"]
] as const;

export default function CompareTool() {
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [results, setResults] = useState<CompareRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [documentKind, setDocumentKind] = useState<"test_report" | "haccp_cert" | "inbound_form">("test_report");

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    setResults(null);
    setPreviewUrl(URL.createObjectURL(f));
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", f);
      form.append("kind", documentKind === "haccp_cert" ? "haccp_cert" : "test_report");
      const upRes = await fetch("/api/upload", { method: "POST", body: form });
      const up = await upRes.json();
      if (!upRes.ok) throw new Error(up.error ?? "업로드 실패");

      const cmpRes = await fetch("/api/ai-providers/compare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attachment_id: up.attachment_id, document_kind: documentKind })
      });
      const cmp = await cmpRes.json();
      if (!cmpRes.ok) throw new Error(cmp.error ?? "비교 실패");
      setResults(cmp.results as CompareRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!results) return;
    const header = ["provider", "model", "ok", "latency_ms", "cost_usd", "overall_conf", ...TARGET_FIELDS.map((f) => f[1])];
    const rows = results.map((r) => [
      r.provider_label,
      r.model_name,
      r.ok,
      r.latency_ms ?? "",
      r.token_cost_usd ?? "",
      r.overall_confidence != null ? r.overall_confidence.toFixed(2) : "",
      ...TARGET_FIELDS.map((f) => String(((r.fields ?? {}) as Record<string, unknown>)[f[0]] ?? ""))
    ]);
    const csv = [header, ...rows].map((cols) => cols.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `provider-compare-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mt-8">
      <div className="rounded-md border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs">
            <span className="block font-medium">문서 종류</span>
            <select
              value={documentKind}
              onChange={(e) => setDocumentKind(e.target.value as typeof documentKind)}
              className="mt-1 rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="test_report">시험성적서</option>
              <option value="haccp_cert">HACCP 인증서</option>
              <option value="inbound_form">입고 양식</option>
            </select>
          </label>
          <label className="text-xs">
            <span className="block font-medium">이미지 업로드 (jpg/png/webp)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={busy} className="mt-1 text-sm" />
          </label>
          {results && (
            <button onClick={exportCsv} className="rounded border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
              CSV 내보내기
            </button>
          )}
        </div>
        {previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="" className="mt-3 max-h-48 rounded border border-slate-200" />
        )}
      </div>

      {busy && <p className="mt-4 animate-pulse text-sm text-slate-600">모든 provider 동시 호출 중...</p>}
      {error && <p className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {results && (
        <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-2 py-2 text-left">Provider</th>
                <th className="px-2 py-2 text-left">Model</th>
                <th className="px-2 py-2 text-right">지연 (ms)</th>
                <th className="px-2 py-2 text-right">비용 (USD)</th>
                <th className="px-2 py-2 text-right">전체 신뢰도</th>
                {TARGET_FIELDS.map(([k, label]) => (
                  <th key={k} className="px-2 py-2 text-left">
                    {label}
                  </th>
                ))}
                <th className="px-2 py-2">상태</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.config_id} className="border-t border-slate-100 align-top">
                  <td className="px-2 py-1.5 font-medium">{r.display_name ?? r.provider_label}</td>
                  <td className="px-2 py-1.5 font-mono">{r.model_name}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{r.latency_ms ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {r.token_cost_usd != null ? `$${r.token_cost_usd.toFixed(5)}` : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {r.overall_confidence != null ? `${Math.round(r.overall_confidence * 100)}%` : "-"}
                  </td>
                  {TARGET_FIELDS.map(([k]) => {
                    const v = ((r.fields ?? {}) as Record<string, unknown>)[k];
                    const conf = r.field_confidences?.[k];
                    return (
                      <td key={k} className="px-2 py-1.5">
                        <div>{v != null && v !== "" ? String(v) : <span className="text-slate-400">-</span>}</div>
                        {conf != null && (
                          <div className="text-[10px] text-slate-500">{Math.round(conf * 100)}%</div>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-center">
                    {r.ok ? (
                      r.needs_review ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">review</span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">ok</span>
                      )
                    ) : (
                      <span title={r.error ?? ""} className="rounded bg-red-100 px-1.5 py-0.5 text-red-800">
                        fail
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {results.some((r) => !r.ok) && (
            <ul className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              {results
                .filter((r) => !r.ok)
                .map((r) => (
                  <li key={r.config_id}>
                    <strong>{r.provider_label}</strong>: {r.error}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <p className="mt-4 text-[11px] text-slate-500">
        같은 이미지를 등록된 모든 provider 로 병렬 호출합니다. NVIDIA OCR 모델은 페어 LLM 후처리까지 거치므로 지연이 LLM 단독보다 깁니다.
      </p>
    </div>
  );
}
