"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Provider = {
  id: string;
  provider: string;
  display_name: string | null;
  model_name: string;
  base_url: string | null;
  is_active: boolean;
  ocr_mode: "direct" | "ocr-then-llm";
  paired_llm_provider_id: string | null;
  last_tested_at: string | null;
  last_test_result: string | null;
};

const PROVIDER_OPTIONS = [
  { value: "claude", label: "Anthropic Claude", models: ["claude-haiku-4-5", "claude-sonnet-4-5", "claude-sonnet-4-7"], defaultBaseUrl: "" },
  { value: "openai", label: "OpenAI", models: ["gpt-4o-mini", "gpt-4o"], defaultBaseUrl: "" },
  { value: "gemini", label: "Google Gemini", models: ["gemini-2.5-flash", "gemini-2.5-pro"], defaultBaseUrl: "" },
  { value: "nvidia-nemotron", label: "NVIDIA Nemotron-OCR", models: ["nvidia/nemotron-ocr-v1"], defaultBaseUrl: "https://integrate.api.nvidia.com/v1" },
  { value: "nvidia-nemoretriever", label: "NVIDIA Nemoretriever-OCR", models: ["nvidia/nemoretriever-ocr-v1"], defaultBaseUrl: "https://integrate.api.nvidia.com/v1" }
];

const PROVIDER_LABEL: Record<string, string> = Object.fromEntries(PROVIDER_OPTIONS.map((o) => [o.value, o.label]));

export default function ProviderManager({ initialProviders }: { initialProviders: Provider[] }) {
  const [providers, setProviders] = useState(initialProviders);
  const [isPending, startTransition] = useTransition();
  const [showAdd, setShowAdd] = useState(false);
  const router = useRouter();

  const refresh = () => {
    fetch("/api/ai-providers")
      .then((r) => r.json())
      .then((d) => d.providers && setProviders(d.providers))
      .catch(() => {});
    router.refresh();
  };

  async function setActive(id: string, active: boolean) {
    startTransition(async () => {
      const r = await fetch(`/api/ai-providers/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ is_active: active })
      });
      if (!r.ok) alert((await r.json()).error ?? "활성화 실패");
      refresh();
    });
  }

  async function remove(id: string) {
    if (!confirm("이 provider 를 삭제하시겠습니까?")) return;
    startTransition(async () => {
      const r = await fetch(`/api/ai-providers/${id}`, { method: "DELETE" });
      if (!r.ok) alert((await r.json()).error ?? "삭제 실패");
      refresh();
    });
  }

  async function testExisting(id: string) {
    const r = await fetch("/api/ai-providers/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id })
    });
    const d = await r.json();
    alert(d.ok ? `✅ 응답 OK (${d.latency_ms}ms)\n${d.echo ?? ""}` : `❌ 실패: ${d.error}`);
    refresh();
  }

  return (
    <div className="mt-8 space-y-6">
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">등록된 Provider ({providers.length})</h2>
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            {showAdd ? "닫기" : "+ 추가"}
          </button>
        </div>

        {providers.length === 0 ? (
          <p className="mt-3 rounded-md border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
            아직 등록된 Provider 가 없습니다. 우측 상단 <strong>+ 추가</strong>로 시작하세요.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {providers.map((p) => (
              <li
                key={p.id}
                className={`rounded-md border bg-white p-4 ${
                  p.is_active ? "border-emerald-300 ring-1 ring-emerald-200" : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{p.display_name ?? PROVIDER_LABEL[p.provider]}</span>
                      {p.is_active && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                          활성
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {PROVIDER_LABEL[p.provider]} · {p.model_name}
                      {p.ocr_mode === "ocr-then-llm" && <span className="ml-1 text-slate-500">(OCR→LLM)</span>}
                    </div>
                    {p.last_test_result && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        마지막 테스트: {p.last_test_result} ({p.last_tested_at ? new Date(p.last_tested_at).toLocaleString("ko-KR") : "-"})
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button
                      onClick={() => testExisting(p.id)}
                      disabled={isPending}
                      className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50 disabled:opacity-50"
                    >
                      테스트
                    </button>
                    {!p.is_active ? (
                      <button
                        onClick={() => setActive(p.id, true)}
                        disabled={isPending}
                        className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        활성화
                      </button>
                    ) : (
                      <button
                        onClick={() => setActive(p.id, false)}
                        disabled={isPending}
                        className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50 disabled:opacity-50"
                      >
                        비활성화
                      </button>
                    )}
                    <button
                      onClick={() => remove(p.id)}
                      disabled={isPending}
                      className="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showAdd && <AddProviderForm onSaved={() => { setShowAdd(false); refresh(); }} existingLlms={providers.filter((p) => ["claude", "openai", "gemini"].includes(p.provider))} />}
    </div>
  );
}

function AddProviderForm({ onSaved, existingLlms }: { onSaved: () => void; existingLlms: Provider[] }) {
  const [provider, setProvider] = useState("claude");
  const [modelName, setModelName] = useState("claude-haiku-4-5");
  const [displayName, setDisplayName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [ocrMode, setOcrMode] = useState<"direct" | "ocr-then-llm">("direct");
  const [pairedLlmId, setPairedLlmId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const opt = PROVIDER_OPTIONS.find((o) => o.value === provider)!;
  const isOcrProvider = provider === "nvidia-nemotron" || provider === "nvidia-nemoretriever";

  function onProviderChange(v: string) {
    setProvider(v);
    const o = PROVIDER_OPTIONS.find((x) => x.value === v);
    setModelName(o?.models[0] ?? "");
    setBaseUrl(o?.defaultBaseUrl ?? "");
    if (v === "nvidia-nemotron" || v === "nvidia-nemoretriever") setOcrMode("ocr-then-llm");
    else setOcrMode("direct");
  }

  async function test() {
    setBusy(true);
    setTestResult(null);
    try {
      const r = await fetch("/api/ai-providers/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, model_name: modelName, api_key: apiKey, base_url: baseUrl || undefined })
      });
      const d = await r.json();
      setTestResult(d.ok ? `✅ 응답 OK (${d.latency_ms}ms): ${(d.echo ?? "").slice(0, 80)}` : `❌ ${d.error}`);
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/ai-providers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider,
          display_name: displayName || undefined,
          model_name: modelName,
          api_key: apiKey,
          base_url: baseUrl || undefined,
          ocr_mode: ocrMode,
          paired_llm_provider_id: ocrMode === "ocr-then-llm" ? pairedLlmId || undefined : undefined
        })
      });
      if (!r.ok) {
        alert((await r.json()).error ?? "저장 실패");
        return;
      }
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="rounded-md border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-semibold">새 Provider 등록</h3>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium">Provider</label>
          <select value={provider} onChange={(e) => onProviderChange(e.target.value)} className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm">
            {PROVIDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium">Model</label>
          <input
            list={`models-${provider}`}
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
          <datalist id={`models-${provider}`}>
            {opt.models.map((m) => <option key={m} value={m} />)}
          </datalist>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium">Display name (선택)</label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={`${opt.label} - 본사용`}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium">API Key</label>
          <input
            type="password"
            required
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-sm"
          />
          <p className="mt-1 text-[11px] text-slate-500">저장 시 AES-256-GCM 으로 암호화됩니다. 저장 후 다시 보이지 않습니다.</p>
        </div>
        {(provider === "openai" || isOcrProvider) && (
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium">Base URL {isOcrProvider && <span className="text-slate-500">(NVIDIA NIM 호환)</span>}</label>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={opt.defaultBaseUrl || "비워두면 기본값"}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-sm"
            />
          </div>
        )}
        {isOcrProvider && (
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium">페어 LLM (OCR 텍스트 후처리용)</label>
            <select value={pairedLlmId} onChange={(e) => setPairedLlmId(e.target.value)} required className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm">
              <option value="">— Claude/OpenAI/Gemini 중 먼저 등록 후 선택 —</option>
              {existingLlms.map((p) => (
                <option key={p.id} value={p.id}>{PROVIDER_LABEL[p.provider]} · {p.model_name}</option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">NVIDIA OCR 모델은 텍스트 추출만 하므로 JSON 필드 매핑은 다른 LLM 이 후처리합니다.</p>
          </div>
        )}
      </div>

      {testResult && (
        <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-2 text-xs">{testResult}</div>
      )}

      <div className="mt-5 flex items-center gap-2">
        <button
          type="button"
          onClick={test}
          disabled={busy || !apiKey || !modelName}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          {busy ? "..." : "테스트 호출"}
        </button>
        <button
          type="submit"
          disabled={busy || !apiKey || !modelName || (isOcrProvider && !pairedLlmId)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          저장
        </button>
      </div>
    </form>
  );
}
