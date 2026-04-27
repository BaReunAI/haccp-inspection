import { NextResponse, type NextRequest } from "next/server";
import { encryptKey } from "@/lib/crypto/envelope";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json();
  const updates: Record<string, unknown> = {};

  for (const k of ["display_name", "model_name", "base_url", "ocr_mode", "paired_llm_provider_id"]) {
    if (body[k] !== undefined) updates[k] = body[k];
  }
  if (typeof body.api_key === "string" && body.api_key.length > 0) {
    const enc = encryptKey(body.api_key);
    updates.api_key_encrypted = enc.ciphertext;
    updates.api_key_iv = enc.iv;
    updates.api_key_tag = enc.tag;
  }

  const admin = createAdminClient();

  // is_active 변경: 활성 1개만 유지
  if (typeof body.is_active === "boolean") {
    if (body.is_active) {
      await admin.from("ai_provider_configs").update({ is_active: false }).neq("id", id);
    }
    updates.is_active = body.is_active;
  }

  const { data, error } = await admin
    .from("ai_provider_configs")
    .update(updates)
    .eq("id", id)
    .select("id, provider, model_name, display_name, is_active")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from("audit_logs").insert({
    entity_type: "ai_provider_configs",
    entity_id: id,
    action: "provider_change",
    actor_user_id: me.id,
    actor_name: me.display_name,
    after_data: { ...updates, api_key_encrypted: updates.api_key_encrypted ? "(updated)" : undefined }
  });

  return NextResponse.json({ provider: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "관리자만 접근 가능" }, { status: 403 });
  }
  const { id } = await params;
  const admin = createAdminClient();
  const { error } = await admin.from("ai_provider_configs").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from("audit_logs").insert({
    entity_type: "ai_provider_configs",
    entity_id: id,
    action: "provider_change",
    actor_user_id: me.id,
    actor_name: me.display_name,
    reason: "deleted"
  });

  return NextResponse.json({ ok: true });
}
