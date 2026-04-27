import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NewRowWizard from "./NewRowWizard";

export const metadata = { title: "월별 입고 점검 - 모바일" };

export default async function MobileLogPage({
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
    return (
      <main className="mx-auto max-w-2xl px-4 py-6">
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          활성 양식(HP-01) 이 없습니다. 마이그레이션 SQL 시드가 적용됐는지 확인하세요.
        </p>
      </main>
    );
  }

  // 해당 월 log 자동 조회/생성
  let { data: log } = await supabase
    .from("inspection_logs")
    .select("id, status, owner_user_id")
    .eq("form_template_id", tmpl.id)
    .eq("year", y)
    .eq("month", m)
    .maybeSingle();

  if (!log) {
    const { data: created, error } = await supabase
      .from("inspection_logs")
      .insert({
        form_template_id: tmpl.id,
        form_version: tmpl.version,
        year: y,
        month: m,
        owner_user_id: user.id
      })
      .select("id, status, owner_user_id")
      .single();
    if (error) {
      return (
        <main className="mx-auto max-w-2xl px-4 py-6">
          <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            일지 생성 실패: {error.message}
          </p>
        </main>
      );
    }
    log = created;
  }

  const { data: rows } = await supabase
    .from("inspection_rows")
    .select(
      "id, row_index, receive_date, item_name, supplier, quantity_kg, judgment, confirmed_by_user, ai_confidence"
    )
    .eq("inspection_log_id", log!.id)
    .order("row_index", { ascending: true });

  const rowList = rows ?? [];
  const nextRowIndex = (rowList[rowList.length - 1]?.row_index ?? 0) + 1;

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">
          {y}년 {m}월 입고 점검
        </h1>
        <Link href={`/logs/${y}/${m}`} className="text-xs text-slate-500 underline">
          PC 일지로
        </Link>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {tmpl.name} · 상태 {log!.status} · 행 {rowList.length}개
      </p>

      <NewRowWizard inspectionLogId={log!.id} nextRowIndex={nextRowIndex} />

      <ul className="mt-6 space-y-2">
        {rowList.length === 0 ? (
          <li className="rounded border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-xs text-slate-500">
            아직 입고 기록이 없습니다. 위 <strong>+ 입고 추가</strong> 로 시작하세요.
          </li>
        ) : (
          rowList.map((r) => (
            <li key={r.id} className="rounded border border-slate-200 bg-white p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {r.row_index}. {r.item_name ?? "(품명 미입력)"}
                </span>
                <span
                  className={
                    r.judgment === "적합"
                      ? "rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800"
                      : r.judgment === "부적합"
                        ? "rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-800"
                        : "rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                  }
                >
                  {r.judgment ?? "판정 없음"}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {r.supplier ?? "(업체 미입력)"} · {r.quantity_kg ?? "-"}kg ·{" "}
                {r.receive_date ?? "입고일 미입력"}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px]">
                {r.ai_confidence != null && (
                  <span className="text-slate-500">
                    AI 신뢰도 {Math.round(Number(r.ai_confidence) * 100)}%
                  </span>
                )}
                {!r.confirmed_by_user && (
                  <span className="text-amber-700">⚠ 본인 확인 미완료</span>
                )}
              </div>
            </li>
          ))
        )}
      </ul>
    </main>
  );
}
