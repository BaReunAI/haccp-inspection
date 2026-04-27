import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const ROLE_LABEL: Record<string, string> = {
  writer: "작성자",
  approver: "승인자",
  admin: "관리자"
};

export default async function AppHeader() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name")
    .eq("id", user.id)
    .single();

  return (
    <header className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          병용식품 HACCP
        </Link>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span>
            {profile?.display_name ?? user.email}{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
              {ROLE_LABEL[profile?.role ?? "writer"] ?? profile?.role}
            </span>
          </span>
          <Link href="/help" className="hover:underline">
            도움말
          </Link>
          {profile?.role === "admin" && (
            <Link href="/settings/ai" className="hover:underline">
              AI 설정
            </Link>
          )}
          <form action="/logout" method="post">
            <button type="submit" className="text-slate-500 hover:text-slate-900">
              로그아웃
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
