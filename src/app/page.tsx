import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const { data: profile } = user
    ? await supabase.from("profiles").select("role, display_name").eq("id", user.id).single()
    : { data: null };

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">
        안녕하세요, {profile?.display_name ?? user?.email}님
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        원·부자재·포장재 입고 육안점검일지 (병용식품-HP-01)
      </p>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link
          href={`/m/log/${year}/${month}`}
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300"
        >
          <div className="text-xs font-medium text-slate-500">현장 (모바일)</div>
          <div className="mt-1 text-base font-semibold">입고 추가</div>
          <div className="mt-1 text-xs text-slate-500">
            카메라로 시험성적서 촬영 → AI 자동 추출 → 확인 후 저장
          </div>
        </Link>

        <Link
          href={`/logs/${year}/${month}`}
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300"
        >
          <div className="text-xs font-medium text-slate-500">사무실 (PC)</div>
          <div className="mt-1 text-base font-semibold">{year}년 {month}월 일지</div>
          <div className="mt-1 text-xs text-slate-500">월별 점검일지 조회·수정·인쇄</div>
        </Link>
      </section>

      <section className="mt-10 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold">진행 상태</h2>
        <ul className="mt-3 space-y-1.5 text-xs">
          <li className="text-emerald-700">✅ Day 1 — 프로젝트 셋업</li>
          <li className="text-emerald-700">✅ Day 2 — 데이터 모델 + 인증 (Supabase)</li>
          <li className="text-slate-400">⏳ Day 3 — Vision Provider 추상화 + AI 설정 UI</li>
          <li className="text-slate-400">⏳ Day 4 — 추출/업로드 API</li>
          <li className="text-slate-400">⏳ Day 5 — 모바일 입력 위저드</li>
          <li className="text-slate-400">⏳ Day 6 — PC 일지/인쇄</li>
        </ul>
      </section>
    </main>
  );
}
