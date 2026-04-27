import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/require-admin";
import { createClient } from "@/lib/supabase/server";
import ProviderManager from "./ProviderManager";

export const metadata = { title: "AI 설정 - 병용식품 HACCP" };

export default async function AiSettingsPage() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login?redirect=/settings/ai");
  if (me.role !== "admin") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-xl font-bold">AI 설정</h1>
        <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          이 페이지는 관리자(admin)만 접근할 수 있습니다. 현재 권한: {me.role}
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const { data: providers } = await supabase
    .from("ai_provider_configs")
    .select("id, provider, display_name, model_name, base_url, is_active, ocr_mode, paired_llm_provider_id, last_tested_at, last_test_result, created_at")
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Vision 설정</h1>
          <p className="mt-1 text-sm text-slate-600">
            시험성적서·인증서 사진에서 정보를 자동 추출할 모델을 선택하고 API 키를 등록합니다. 키는 AES-256-GCM으로 암호화되어 저장됩니다.
          </p>
        </div>
        <a
          href="/settings/ai/compare"
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
        >
          Provider 비교 →
        </a>
      </div>
      <ProviderManager initialProviders={providers ?? []} />
    </main>
  );
}
