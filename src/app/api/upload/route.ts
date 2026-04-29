import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/require-admin";

export const maxDuration = 30;
export const runtime = "nodejs";

const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

export async function POST(req: NextRequest) {
  try {
    return await handle(req);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error ? e.stack : undefined;
    console.error("[/api/upload] unhandled exception:", msg, stack);
    return NextResponse.json(
      { error: `서버 오류: ${msg}`, where: "upload.POST" },
      { status: 500 }
    );
  }
}

async function handle(req: NextRequest) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file 필드가 필요합니다." }, { status: 400 });
  }
  if (!ALLOWED_MIMES.includes(file.type)) {
    return NextResponse.json({ error: `지원하지 않는 형식: ${file.type}. (jpg/png/webp)` }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "10MB 이하 파일만 가능" }, { status: 400 });
  }

  const inspectionRowId = (form.get("inspection_row_id") as string) || null;
  const inspectionLogId = (form.get("inspection_log_id") as string) || null;
  const kind = ((form.get("kind") as string) || "photo") as "test_report" | "haccp_cert" | "photo" | "other";

  const path = `${me.id}/${randomUUID()}.${EXT[file.type]}`;
  const buf = Buffer.from(await file.arrayBuffer());

  const admin = createAdminClient();
  const { error: upErr } = await admin.storage.from("attachments").upload(path, buf, {
    contentType: file.type,
    upsert: false
  });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  const { data: row, error: insErr } = await admin
    .from("attachments")
    .insert({
      inspection_row_id: inspectionRowId,
      inspection_log_id: inspectionLogId,
      storage_path: path,
      kind,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: me.id
    })
    .select("id, storage_path, kind, mime_type, size_bytes")
    .single();

  if (insErr) {
    // 업로드는 됐는데 DB insert 실패 → orphan 방지
    await admin.storage.from("attachments").remove([path]);
    return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  // 1시간 signed URL 함께 반환 (미리보기용)
  const { data: signed } = await admin.storage.from("attachments").createSignedUrl(path, 3600);

  return NextResponse.json({
    attachment_id: row.id,
    storage_path: row.storage_path,
    signed_url: signed?.signedUrl,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    kind: row.kind
  });
}
