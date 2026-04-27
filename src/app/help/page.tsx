import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth/require-admin";

export const metadata = { title: "사용 가이드 - 병용식품 HACCP" };

export default async function HelpPage() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login?redirect=/help");

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">사용 가이드 (5분)</h1>
      <p className="mt-1 text-sm text-slate-600">
        원·부자재·포장재 입고 육안점검일지 (병용식품-HP-01) 디지털화 앱
      </p>

      <Section title="① 현장에서 입고 검수할 때 (모바일)">
        <Step n={1} title="입고 시점에 스마트폰 브라우저로 접속">
          이 앱 주소를 즐겨찾기에 추가해 두세요. 첫 화면에서 <strong>"입고 추가"</strong>{" "}
          카드를 누르거나{" "}
          <Link href={`/m/log/${y}/${m}`} className="text-blue-700 underline">
            여기
          </Link>{" "}
          로 바로 진입.
        </Step>
        <Step n={2} title="+ 입고 추가 → 시험성적서 사진 촬영">
          버튼을 누르면 카메라가 열립니다 (또는 갤러리에서 선택). 거래처가 함께 준{" "}
          <strong>시험성적서</strong>를 또렷하게 한 장 찍으세요. 표가 화면에 꽉 차도록.
        </Step>
        <Step n={3} title="AI 자동 추출 결과 확인">
          품명·업체·제조일·유통기한·판정이 자동으로 채워집니다. 색상 배지는 신뢰도:
          <ul className="mt-1 list-inside list-disc text-xs">
            <li>🟢 90% 이상 — 거의 정확. 그대로 OK</li>
            <li>🟡 70~89% — 한 번 더 확인</li>
            <li>🔴 70% 미만 — 빨간 테두리, <strong>반드시 원본과 대조</strong></li>
          </ul>
        </Step>
        <Step n={4} title="육안검사 4항목 + 차량온도 + 판정 입력">
          성상 / 이미이취 / 색택 / 청결상태 → ○ 또는 X. 차량은 "상온" 또는 ℃ 숫자.
        </Step>
        <Step n={5} title='"본인 확인" 체크 → 저장'>
          <strong className="text-amber-800">
            HACCP 규정상 작성자가 최종 책임을 집니다.
          </strong>{" "}
          AI 추출본과 원본 문서를 대조한 뒤 체크하세요.
        </Step>
      </Section>

      <Section title="② 월말에 인쇄할 때 (PC)">
        <Step n={1} title="PC 브라우저로 접속 → 해당 월 일지">
          <Link href={`/logs/${y}/${m}`} className="text-blue-700 underline">
            {y}년 {m}월 일지
          </Link>{" "}
          진입. 그 달의 입고 행이 표로 보입니다.
        </Step>
        <Step n={2} title="우상단 인쇄/PDF 버튼">
          버튼 누르면 인쇄 미리보기가 뜹니다. 마스터 양식과 같은 형식.
        </Step>
        <Step n={3} title="브라우저 인쇄로 종이 출력 또는 PDF 저장">
          Ctrl+P (Mac: Cmd+P) → A4 가로 → 프린터 또는 "PDF로 저장". 결재용으로 사용하거나
          백업 폴더에 보관.
        </Step>
      </Section>

      <Section title="③ 부적합 발생 시 (이탈조치)">
        <p className="text-sm">
          모바일 입력 시 판정에 <strong className="text-red-700">부적합</strong>을
          선택하세요. 인쇄 페이지 마지막에 "이탈시 개선조치 사항" 섹션이 빈 칸으로
          출력되며, 이 칸에 수기로 이탈내용·개선조치·조치자를 적습니다. (Phase 2에서 앱
          내에서 직접 입력 가능 예정)
        </p>
      </Section>

      <Section title="④ 자주 묻는 질문">
        <FAQ q="사진을 잘못 찍었어요. 다시 찍을 수 있나요?">
          위저드 화면에서 <strong>닫기</strong>를 누르고 다시 + 입고 추가로 시작하세요.
          저장 전에는 언제든 새로 찍을 수 있습니다.
        </FAQ>
        <FAQ q="AI 추출이 실패해요.">
          빨간 알림이 표시되면 수동 입력 모드로 자동 전환됩니다. 모든 칸을 직접 채우고
          저장하면 됩니다. 자주 발생하면 관리자에게 알려주세요 (다른 AI 모델로 교체
          가능).
        </FAQ>
        <FAQ q="이미 저장한 행을 수정해야 해요.">
          현재 Phase 1에서는 모바일에서 같은 행 번호로 다시 추가 후 관리자가 잘못된 행을
          삭제하는 방식입니다. Phase 2에서 직접 수정 기능이 추가됩니다.
        </FAQ>
        <FAQ q="비밀번호가 기억 안 나요.">
          관리자(안병용)에게 알려주세요. Supabase Dashboard에서 비밀번호 재설정 메일
          발송 가능합니다.
        </FAQ>
      </Section>

      <Section title="⑤ HACCP 규정 안내">
        <ul className="space-y-1 text-sm text-slate-700">
          <li>
            • 모든 작성·수정·승인 액션은 자동으로 감사 로그(audit_logs)에 기록되며
            <strong> 변경할 수 없습니다.</strong>
          </li>
          <li>• 첨부 사진은 비공개 저장소에 보관 (다운로드 시 1시간 유효 링크)</li>
          <li>• AI 추출본과 사용자가 최종 저장한 값을 모두 보존 (감사용)</li>
          <li>• 보관 기간: 운영 정책에 따라 2~3년 (정기 백업 권장)</li>
        </ul>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-slate-900 text-xs font-medium text-white">
        {n}
      </div>
      <div>
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-1 text-sm text-slate-700">{children}</div>
      </div>
    </div>
  );
}

function FAQ({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="rounded border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer text-sm font-medium">{q}</summary>
      <div className="mt-2 text-sm text-slate-700">{children}</div>
    </details>
  );
}
