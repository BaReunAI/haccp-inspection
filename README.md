# 병용식품 HACCP 입고 점검일지 디지털화 앱

원·부자재·포장재 입고 육안점검일지(병용식품-HP-01)를 종이 → 디지털로 전환합니다. 현장에서 시험성적서를 사진 찍으면 Vision AI가 자동 추출하고, 작성자가 확인/수정 후 저장합니다.

전체 구현 계획: `C:\Users\wsoh5\.claude\plans\d-users-wsoh5-desktop-ai-54-purring-falcon.md`
원본 양식 참고: `docs/refs/1-master.pdf`, `docs/refs/1-data.pdf`

---

## 기술 스택

- **Frontend**: Next.js 14 (App Router) + TypeScript + Tailwind
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Postgres RLS)
- **AI Vision**: 멀티 프로바이더 — Claude / OpenAI / Gemini / NVIDIA Nemotron-OCR / Nemoretriever-OCR (사용자가 admin 설정 화면에서 모델 선택, API 키 등록)
- **PWA**: 모바일 카메라 접근 + PC 인쇄(브라우저 PDF) 단일 코드베이스
- **배포**: Vercel

---

## 디렉토리 구조 (예정)

```
src/
  app/
    layout.tsx, page.tsx, globals.css
    login/page.tsx                  # 로그인 (Day 2)
    settings/ai/page.tsx            # AI provider 설정 (admin) (Day 3)
    api/
      upload/route.ts               # Presigned URL 발급 (Day 4)
      extract/route.ts              # Vision 추출 (Day 4)
      ai-providers/route.ts         # provider CRUD (Day 3)
      ai-providers/test/route.ts    # provider 테스트 호출 (Day 3)
    m/                              # 모바일 페이지 (Day 5)
      log/[id]/row/new/page.tsx
    logs/[year]/[month]/            # PC 월별 일지 (Day 6)
      page.tsx
      print/page.tsx
  components/
    print/HP01PrintLayout.tsx       # 1-master.pdf 1:1 인쇄 (Day 6)
  lib/
    supabase/
      client.ts                     # 브라우저용 Supabase 클라이언트 (Day 2)
      server.ts                     # Server Components/Actions용 (Day 2)
      admin.ts                      # service_role 키 사용, RLS 우회 (Day 2)
    crypto/envelope.ts              # API 키 AES-256-GCM (Day 3)
    vision/
      types.ts                      # VisionProvider 인터페이스 (Day 3)
      index.ts                      # 활성 provider orchestrator (Day 3)
      prompts.ts                    # 추출 프롬프트 (Day 3)
      providers/
        claude.ts, openai.ts, gemini.ts,
        nvidia-nemotron.ts, nvidia-nemoretriever.ts
docs/
  refs/                             # 원본 양식 PDF
  02-design/data-model.md           # 9개 테이블 스키마
public/
  manifest.webmanifest              # PWA
```

---

## 개발 환경 셋업

```bash
# 1. 의존성 설치
npm install

# 2. 환경변수 (bkend.ai 가입 후 발급받은 값 입력)
cp .env.example .env.local
# .env.local 편집

# 3. 개발 서버
npm run dev
# → http://localhost:3000
```

---

## 사용자가 직접 준비할 것 (Day별)

| Day | 외부 서비스 가입/준비 |
|---|---|
| Day 2 | **[Supabase](https://supabase.com)** 가입(GitHub/이메일) → 새 프로젝트 생성 (리전: **Northeast Asia (Seoul) ap-northeast-2** 권장) → 3개 값 복사해 `.env.local`: ① **Settings → Data API**에서 `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`  ② **Settings → API Keys**(새 시스템)에서 `Publishable key` (`sb_publishable_*`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  ③ 같은 페이지의 `Secret key` (`sb_secret_*`) → `SUPABASE_SECRET_KEY`. 마이그레이션은 SQL Editor에 붙여넣거나 `supabase` CLI |
| Day 3 | `AI_KEY_ENCRYPTION_SECRET` 생성: `node -e "console.log(crypto.randomBytes(32).toString('hex'))"` 결과를 `.env.local`에 입력 |
| Day 3 이후 | AI Provider API 키 1개 이상 — Anthropic / OpenAI / Google AI Studio / [build.nvidia.com](https://build.nvidia.com) 中 택1 (앱 안 admin 설정 화면에서 입력, 환경변수 X) |
| Day 8 | **Vercel** 계정 + GitHub 리포 연결 (배포용) |

> 가성비 디폴트 추천: **Claude Haiku 4.5** (한국어 표·도장 정확도 + 구조화 JSON 안정). 대량 처리 비용이 우선이면 **Gemini 2.5 Flash**.

---

## Phase 1 진행 일정 (8일)

1. **Day 1** ✅ Next.js 14 + Tailwind 셋업, 디렉토리 구조, env 템플릿
2. **Day 2** bkend 9개 테이블 + RLS, 로그인, role 가드
3. **Day 3** Vision Provider 추상화 5종 + 키 봉투 암호화 + `/settings/ai`
4. **Day 4** `/api/upload` + `/api/extract` (활성 provider 호출, ai_extraction_jobs 보존)
5. **Day 5** 모바일 입력 위저드 (카메라 → AI → 확인/수정 → 저장)
6. **Day 6** PC 월별 일지 편집 + HP01 인쇄 페이지 (1-master.pdf 1:1 매칭)
7. **Day 7** 통합 테스트 + 5개 provider 정확도/지연/비용 비교 표
8. **Day 8** 프로덕션 배포 + 병용식품 계정 생성 + 사용 가이드

---

## Phase 1 통합 테스트 체크리스트 (Day 7)

### A. 인증/권한
- [ ] 비로그인 사용자가 `/`, `/logs/...`, `/m/log/...`, `/settings/ai` 접근 시 자동으로 `/login`으로 리다이렉트
- [ ] writer 권한 사용자가 `/settings/ai` 접근 시 "관리자 전용" 안내 표시
- [ ] admin 사용자만 `/settings/ai`, `/settings/ai/compare`에서 정상 동작
- [ ] 헤더 우상단에 본인 role 배지(작성자/승인자/관리자) 표시

### B. Vision Provider 5종 동작
1. `/settings/ai` 에서 Claude / OpenAI / Gemini 中 1개 등록 + 테스트 호출 → `ok (xxx ms)`
2. (선택) NVIDIA Nemotron-OCR 또는 Nemoretriever-OCR 등록 (페어 LLM 필수)
3. `/settings/ai/compare` 에서 1-data.pdf 첫 페이지 캡처 jpg 업로드 → 모든 provider 결과 표 확인
4. **CSV 내보내기**로 정확도/지연/비용 비교 데이터 저장 (강의 자료)

### C. 모바일 입력 골든패스
1. http://localhost:3000 → 홈 → "입고 추가" 카드 → `/m/log/2026/4`
2. **+ 입고 추가** → 시험성적서 사진 업로드
3. AI 추출 결과로 품명/업체/제조일/유통기한/판정이 자동 prefill
4. 신뢰도 배지 🟢🟡🔴 정상 표시 (낮은 필드는 빨강 테두리)
5. 육안검사 4항목 OX + 차량온도 + 본인 확인 체크 → 저장
6. 행 카드가 목록에 추가되고 AI 신뢰도/판정이 보임

### D. PC 일지/인쇄
1. `/logs/2026/4` 접속 → 표에 행 보임
2. **인쇄/PDF** 클릭 → `/logs/2026/4/print` 진입
3. 브라우저 인쇄 (Ctrl/Cmd+P) → A4 가로 → PDF 저장
4. 출력 PDF를 `docs/refs/1-master.pdf`와 겹쳐 비교 — 컬럼 위치/구조 일치
5. 행 14개 초과 시 자동 페이지 분할 + "이탈시 개선조치 사항" 마지막 페이지 표시

### E. 보안 점검
- [ ] DevTools 네트워크 탭에서 `api_key_encrypted` / `api_key_iv` / `api_key_tag` 값이 응답에 절대 노출되지 않음
- [ ] `/api/ai-providers` GET 응답이 admin 외 403
- [ ] `inspection_rows` insert 시 RLS로 본인 소유 log 만 가능 (writer 권한 사용자 테스트)
- [ ] `audit_logs` UPDATE/DELETE 정책 없음 — 누구도 못함 (RLS 검증)

### F. 데이터 무결성
- [ ] 같은 attachment 로 `/api/extract` 두 번 호출 → 두 번째는 `cached: true` 반환 (비용 절감)
- [ ] AI 추출 실패 시 `ai_extraction_jobs.status = 'failed'` + `error_message` 기록
- [ ] `confirmed_by_user = false` 인 행은 모바일에서 ⚠ 표시

---

## Day 8: 프로덕션 배포 (Vercel + Cloudflare DNS)

### A. GitHub 리포 (5분)
```bash
git init
git add .
git commit -m "Phase 1 MVP: HACCP inspection app"

# GitHub CLI 사용
gh repo create haccp-inspection --private --source=. --push
# 또는 GitHub 웹에서 빈 리포 만들고 push
```

### B. Vercel 배포 (5분)
1. https://vercel.com 가입(GitHub) → **New Project** → 위 리포 선택
2. Framework: **Next.js** (자동 감지)
3. **Environment Variables** 입력 (`.env.local`과 동일):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `AI_KEY_ENCRYPTION_SECRET` (로컬과 **같은 값**, 다르면 기존 등록 키 복호화 불가)
   - `NEXT_PUBLIC_APP_URL` = https://임시URL (E단계에서 도메인 연결 후 갱신)
4. **Deploy** → 2분 후 `https://xxx.vercel.app` 에서 동작 확인 (가입/로그인 테스트)

### C. Supabase 프로덕션 설정 (3분)
1. **Authentication → URL Configuration**:
   - Site URL: 일단 `https://xxx.vercel.app` (D 후 본인 도메인으로 변경)
   - Redirect URLs: `https://xxx.vercel.app/**` 추가
2. **Authentication → Providers → Email**: Confirm email **ON** (운영용 보안 강화)
3. (선택) **Authentication → Email Templates → SMTP Settings**: 자체 도메인 SMTP 등록 (Brevo/Resend/SendGrid 무료 티어로 시작 가능)

### D. Cloudflare DNS 연결 (5분)
1. Vercel Project → **Settings → Domains** → Add → `본인도메인.com` (또는 `haccp.본인도메인.com`)
2. Vercel이 안내하는 DNS 레코드 복사 (보통 `cname.vercel-dns.com`)
3. **Cloudflare Dashboard** → 본인 도메인 → **DNS → Records → Add record**:
   - Type: **CNAME**
   - Name: `@` (루트) 또는 `haccp` (서브도메인)
   - Target: `cname.vercel-dns.com`
   - Proxy status: 🟠 **Proxied** (Cloudflare CDN/WAF/DDoS 보호)
4. 5~10분 대기 → Vercel에서 "Valid Configuration" 표시 → SSL 자동 발급
5. Vercel 환경변수 `NEXT_PUBLIC_APP_URL` 을 `https://본인도메인.com` 으로 갱신 → 재배포

### E. Supabase Site URL 본인 도메인으로 갱신
- Authentication → URL Configuration → Site URL 갱신 (이메일 인증 링크가 본인 도메인으로 가도록)

### F. 첫 admin 계정 + provider 등록 + 사용자 교육
1. `https://본인도메인.com/login` 가입 → 이메일 인증
2. SQL Editor에서 admin 승격 (이메일 입력)
3. `/settings/ai`에서 LLM provider 등록(Claude Haiku 4.5 권장) + 활성화
4. `/help` 페이지를 사용자에게 공유 (5분 가이드)
5. 안병용/안영자 계정 생성 → 각각 admin/approver role

### 운영 체크 (배포 후)
- [ ] DevTools 네트워크에서 `api_key_encrypted` 응답 노출 0건
- [ ] 비로그인 `/api/extract` 호출 → 401 또는 redirect
- [ ] `/help` 가이드대로 1건 입력 → 인쇄 → 마스터 양식 비교
- [ ] Cloudflare WAF 룰 (선택): `/api/*` Rate Limit 100req/10min

---

## HACCP 규정 준수 포인트

- **변경이력(audit_logs)**: 모든 작성·수정·승인 액션을 추가-only로 기록
- **결재 잠금**: 승인 후 일반 사용자 수정 불가 (admin 재오픈 시 사유 + printVersion 증가)
- **첨부 보관**: visibility=protected, 1시간 presigned URL, 보관기간 2~3년
- **AI 책임 분리**: 모든 AI 추출 결과는 사용자가 "본인 확인" 체크해야 저장 가능
#   h a c c p - i n s p e c t i o n  
 