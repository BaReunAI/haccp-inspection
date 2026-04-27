import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import HP01PrintLayout, { type HP01Row, type HP01Deviation } from "@/components/print/HP01PrintLayout";
import PrintButton from "@/components/print/PrintButton";

export const metadata = { title: "인쇄 - 입고 점검일지" };

export default async function PrintPage({
  params
}: {
  params: Promise<{ year: string; month: string }>;
}) {
  const { year, month } = await params;
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) redirect("/");

  const supabase = await createClient();

  const { data: tmpl } = await supabase
    .from("form_templates")
    .select("id, code")
    .eq("code", "병용식품-HP-01")
    .eq("is_active", true)
    .maybeSingle();
  if (!tmpl) return <main className="p-6">활성 양식 없음</main>;

  const { data: log } = await supabase
    .from("inspection_logs")
    .select("id, owner_user_id, approved_by")
    .eq("form_template_id", tmpl.id)
    .eq("year", y)
    .eq("month", m)
    .maybeSingle();
  if (!log) return <main className="p-6">{y}년 {m}월 일지 없음</main>;

  const { data: rows } = await supabase
    .from("inspection_rows")
    .select("*")
    .eq("inspection_log_id", log.id)
    .order("row_index", { ascending: true });

  const { data: deviations } = await supabase
    .from("deviations")
    .select("*")
    .eq("inspection_log_id", log.id)
    .order("deviation_date", { ascending: true });

  const userIds = [log.owner_user_id, log.approved_by].filter(Boolean) as string[];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds.length > 0 ? userIds : ["00000000-0000-0000-0000-000000000000"]);

  const ownerName = profiles?.find((p) => p.id === log.owner_user_id)?.display_name ?? "-";
  const approverName = log.approved_by
    ? profiles?.find((p) => p.id === log.approved_by)?.display_name ?? "-"
    : "안영자";

  return (
    <main className="mx-auto max-w-[290mm] bg-white p-6 print:p-0">
      <div className="no-print mb-4 flex items-center justify-between">
        <h1 className="text-base font-semibold">
          {y}년 {m}월 입고 점검일지 — 인쇄 미리보기
        </h1>
        <div className="flex gap-2 text-xs">
          <a href={`/logs/${y}/${m}`} className="rounded border border-slate-300 px-2 py-1">
            ← 목록으로
          </a>
          <PrintButton />
        </div>
      </div>

      <HP01PrintLayout
        year={y}
        month={m}
        documentNo={tmpl.code}
        effectiveDate="2024.01.02"
        ownerName={ownerName}
        approverName={approverName}
        rows={(rows ?? []) as HP01Row[]}
        deviations={(deviations ?? []) as HP01Deviation[]}
      />

    </main>
  );
}
