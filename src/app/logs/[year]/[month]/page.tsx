import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "월별 점검일지 - PC" };

function shiftMonth(y: number, m: number, delta: number): { y: number; m: number } {
  const d = new Date(y, m - 1 + delta, 1);
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
}

export default async function PcLogPage({
  params
}: {
  params: Promise<{ year: string; month: string }>;
}) {
  const { year, month } = await params;
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) redirect("/");

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: tmpl } = await supabase
    .from("form_templates")
    .select("id, version, name")
    .eq("code", "병용식품-HP-01")
    .eq("is_active", true)
    .maybeSingle();
  if (!tmpl) {
    return <main className="p-6">활성 양식 없음</main>;
  }

  let { data: log } = await supabase
    .from("inspection_logs")
    .select("id, status, owner_user_id, document_no")
    .eq("form_template_id", tmpl.id)
    .eq("year", y)
    .eq("month", m)
    .maybeSingle();

  if (!log) {
    const { data: created } = await supabase
      .from("inspection_logs")
      .insert({
        form_template_id: tmpl.id,
        form_version: tmpl.version,
        year: y,
        month: m,
        owner_user_id: user.id
      })
      .select("id, status, owner_user_id, document_no")
      .single();
    log = created;
  }

  const { data: rows } = await supabase
    .from("inspection_rows")
    .select("*")
    .eq("inspection_log_id", log!.id)
    .order("row_index", { ascending: true });

  const prev = shiftMonth(y, m, -1);
  const next = shiftMonth(y, m, +1);
  const list = rows ?? [];

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{y}년 {m}월 입고 점검일지</h1>
          <p className="mt-1 text-xs text-slate-500">
            {tmpl.name} · 상태 {log!.status} · 행 {list.length}개
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Link href={`/logs/${prev.y}/${prev.m}`} className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50">
            ← {prev.y}.{prev.m}
          </Link>
          <Link href={`/logs/${next.y}/${next.m}`} className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50">
            {next.y}.{next.m} →
          </Link>
          <Link
            href={`/m/log/${y}/${m}`}
            className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
          >
            모바일 입력
          </Link>
          <Link
            href={`/logs/${y}/${m}/print`}
            className="rounded bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800"
          >
            인쇄/PDF
          </Link>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="px-2 py-2 text-left">#</th>
              <th className="px-2 py-2 text-left">입고일</th>
              <th className="px-2 py-2 text-left">품명</th>
              <th className="px-2 py-2 text-left">입고업체</th>
              <th className="px-2 py-2 text-right">입고량(kg)</th>
              <th className="px-2 py-2 text-left">제조일</th>
              <th className="px-2 py-2 text-left">유통기한</th>
              <th className="px-2 py-2">육안검사</th>
              <th className="px-2 py-2 text-left">차량온도</th>
              <th className="px-2 py-2">시험성적서</th>
              <th className="px-2 py-2 text-left">판정</th>
              <th className="px-2 py-2 text-left">AI 신뢰도</th>
              <th className="px-2 py-2">확인</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-2 py-12 text-center text-slate-400">
                  입고 기록 없음. 우측 상단 <strong>모바일 입력</strong>으로 추가하세요.
                </td>
              </tr>
            ) : (
              list.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-2 py-1.5">{r.row_index}</td>
                  <td className="px-2 py-1.5">{r.receive_date ?? "-"}</td>
                  <td className="px-2 py-1.5 font-medium">{r.item_name ?? "-"}</td>
                  <td className="px-2 py-1.5">{r.supplier ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{r.quantity_kg ?? "-"}</td>
                  <td className="px-2 py-1.5">{r.manufacture_date ?? "-"}</td>
                  <td className="px-2 py-1.5">{r.expiration_date ?? "-"}</td>
                  <td className="px-2 py-1.5 text-center font-mono">
                    {r.visual_appearance ?? "-"} {r.visual_odor ?? "-"} {r.visual_color ?? "-"} {r.visual_cleanliness ?? "-"}
                  </td>
                  <td className="px-2 py-1.5">{r.vehicle_temp ?? "-"}</td>
                  <td className="px-2 py-1.5 text-center">{r.has_test_report ? "○" : "×"}</td>
                  <td className="px-2 py-1.5">
                    <span
                      className={
                        r.judgment === "적합"
                          ? "rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800"
                          : r.judgment === "부적합"
                            ? "rounded bg-red-100 px-1.5 py-0.5 text-red-800"
                            : "text-slate-400"
                      }
                    >
                      {r.judgment ?? "-"}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    {r.ai_confidence != null ? `${Math.round(Number(r.ai_confidence) * 100)}%` : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-center">{r.confirmed_by_user ? "✓" : "⚠"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Phase 1 MVP: PC에서는 보기/인쇄만 지원합니다. 행 추가·수정은 모바일 또는 PC에서{" "}
        <Link href={`/m/log/${y}/${m}`} className="underline">
          모바일 입력
        </Link>
        {" "}경로로 진행하세요.
      </p>
    </main>
  );
}
