import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "로그인 - 병용식품 HACCP"
};

async function login(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const redirectTo = String(formData.get("redirect") ?? "/");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }
  redirect(redirectTo || "/");
}

async function signup(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("display_name") ?? "").trim();

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName || email } }
  });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }
  redirect(`/login?notice=${encodeURIComponent("이메일을 확인하여 가입을 완료하세요.")}`);
}

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string; redirect?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const isSignup = params.mode === "signup";
  const action = isSignup ? signup : login;

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold tracking-tight">병용식품 HACCP</h1>
      <p className="mt-1 text-sm text-slate-600">
        {isSignup ? "새 계정 만들기" : "원·부자재 입고 점검일지 — 로그인"}
      </p>

      {params.error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {params.error}
        </div>
      )}
      {params.notice && (
        <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {params.notice}
        </div>
      )}

      <form action={action} className="mt-6 space-y-4">
        {isSignup && (
          <div>
            <label className="block text-sm font-medium">이름</label>
            <input
              name="display_name"
              type="text"
              required
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
        )}
        <div>
          <label className="block text-sm font-medium">이메일</label>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">비밀번호</label>
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={isSignup ? "new-password" : "current-password"}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        {!isSignup && (
          <input type="hidden" name="redirect" value={params.redirect ?? "/"} />
        )}
        <button
          type="submit"
          className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          {isSignup ? "가입하기" : "로그인"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-500">
        {isSignup ? (
          <a href="/login" className="hover:underline">
            이미 계정이 있으신가요? 로그인
          </a>
        ) : (
          <a href="/login?mode=signup" className="hover:underline">
            계정이 없으신가요? 가입
          </a>
        )}
      </p>
    </main>
  );
}
