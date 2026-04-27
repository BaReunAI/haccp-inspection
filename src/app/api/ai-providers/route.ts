import { NextResponse, type NextRequest } from "next/server";
import { encryptKey, maskKey } from "@/lib/crypto/envelope";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_provider_configs")
    .select("id, provider, display_name, model_name, base_url, is_active, is_default, ocr_mode, paired_llm_provider_id, last_tested_at, last_test_result, created_at")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ providers: data });
}

export async function POST(req: NextRequest) {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }
  const body = await req.json();
  const {
    provider,
    display_name,
    model_name,
    api_key,
    base_url,
    ocr_mode = "direct",
    paired_llm_provider_id
  } = body ?? {};

  if (!provider || !model_name || !api_key) {
    return NextResponse.json({ error: "provider, model_name, api_key 필수" }, { status: 400 });
  }
  const validProviders = ["claude", "openai", "gemini", "nvidia-nemotron", "nvidia-nemoretriever"];
  if (!validProviders.includes(provider)) {
    return NextResponse.json({ error: "지원하지 않는 provider" }, { status: 400 });
  }

  const enc = encryptKey(api_key);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ai_provider_configs")
    .insert({
      provider,
      display_name: display_name ?? `${provider} (${maskKey(api_key)})`,
      model_name,
      api_key_encrypted: enc.ciphertext,
      api_key_iv: enc.iv,
      api_key_tag: enc.tag,
      base_url: base_url ?? null,
      ocr_mode,
      paired_llm_provider_id: paired_llm_provider_id ?? null,
      created_by: me.id
    })
    .select("id, provider, model_name, display_name")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from("audit_logs").insert({
    entity_type: "ai_provider_configs",
    entity_id: data.id,
    action: "provider_change",
    actor_user_id: me.id,
    actor_name: me.display_name,
    after_data: { provider, model_name, display_name: data.display_name }
  });

  return NextResponse.json({ provider: data });
}
