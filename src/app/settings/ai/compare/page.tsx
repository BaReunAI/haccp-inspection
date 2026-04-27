import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/require-admin";
import CompareTool from "./CompareTool";

export const metadata = { title: "Provider 비교 - 병용식품 HACCP" };

export default async function ComparePage() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login?redirect=/settings/ai/compare");
  if (me.role !== "admin") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-xl font-bold">Provider 비교</h1>
        <p className="mt-2 text-sm text-amber-700">관리자 전용</p>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Provider 정확도/지연/비용 비교</h1>
      <p className="mt-1 text-sm text-slate-600">
        같은 이미지를 등록된 모든 provider 로 동시에 호출해 결과를 비교합니다. 강의 자료 데이터 수집과 운영 디폴트 결정에 사용하세요.
      </p>
      <CompareTool />
    </main>
  );
}
