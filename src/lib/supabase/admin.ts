import { createClient } from "@supabase/supabase-js";

// service_role 키 사용. RLS 우회. 절대 클라이언트 번들에 import 금지.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error("SUPABASE_SECRET_KEY 또는 URL이 설정되지 않았습니다.");
  }
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
