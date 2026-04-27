-- HACCP 입고점검일지 - 초기 스키마
-- 9개 테이블 + RLS 정책 + Storage bucket + seed (HP-01)

create extension if not exists "pgcrypto";

-- ============================================================
-- 1) profiles (auth.users 1:1 확장)
-- ============================================================
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'writer' check (role in ('writer','approver','admin')),
  display_name text,
  signature_file_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 회원가입 시 profile 자동 생성
create or replace function handle_new_user() returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'display_name', new.email));
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================
-- 헬퍼 함수
-- ============================================================
create or replace function current_role_name() returns text language sql security definer stable as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function is_admin() returns boolean language sql security definer stable as $$
  select coalesce((select role from profiles where id = auth.uid()), '') = 'admin';
$$;

create or replace function is_approver_or_admin() returns boolean language sql security definer stable as $$
  select coalesce((select role from profiles where id = auth.uid()), '') in ('approver','admin');
$$;

-- updated_at 자동 갱신 트리거 함수
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

-- ============================================================
-- 2) form_templates (양식 정의)
-- ============================================================
create table form_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  version int not null default 1,
  field_schema jsonb not null,
  print_layout_key text not null,
  effective_from date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 3) inspection_logs (월별 점검일지 헤더)
-- ============================================================
create table inspection_logs (
  id uuid primary key default gen_random_uuid(),
  form_template_id uuid not null references form_templates(id),
  form_version int not null,
  year int not null,
  month int not null check (month between 1 and 12),
  document_no text,
  department_name text,
  owner_user_id uuid not null references auth.users(id),
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  rejection_reason text,
  print_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, month, form_template_id)
);

create index inspection_logs_year_month_idx on inspection_logs (year, month);
create index inspection_logs_status_idx on inspection_logs (status);
create index inspection_logs_owner_idx on inspection_logs (owner_user_id);

create trigger inspection_logs_updated before update on inspection_logs
  for each row execute function set_updated_at();

-- ============================================================
-- 4) inspection_rows (한 행 = 한 입고건)
-- ============================================================
create table inspection_rows (
  id uuid primary key default gen_random_uuid(),
  inspection_log_id uuid not null references inspection_logs(id) on delete cascade,
  row_index int not null,
  receive_date date,
  item_name text,
  supplier text,
  quantity_kg numeric,
  expiration_date date,
  manufacture_date date,
  visual_appearance text check (visual_appearance in ('O','X')),
  visual_odor text check (visual_odor in ('O','X')),
  visual_color text check (visual_color in ('O','X')),
  visual_cleanliness text check (visual_cleanliness in ('O','X')),
  vehicle_temp text,
  has_test_report boolean not null default false,
  judgment text check (judgment in ('적합','부적합')),
  remark text,
  ai_extraction_id uuid,
  ai_confidence numeric,
  confirmed_by_user boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (inspection_log_id, row_index)
);

create index inspection_rows_log_idx on inspection_rows (inspection_log_id);
create index inspection_rows_receive_date_idx on inspection_rows (receive_date);
create index inspection_rows_item_idx on inspection_rows (item_name);

create trigger inspection_rows_updated before update on inspection_rows
  for each row execute function set_updated_at();

-- ============================================================
-- 5) attachments (증빙 파일 메타)
-- ============================================================
create table attachments (
  id uuid primary key default gen_random_uuid(),
  inspection_row_id uuid references inspection_rows(id) on delete set null,
  inspection_log_id uuid references inspection_logs(id) on delete set null,
  storage_path text not null,
  kind text not null check (kind in ('test_report','haccp_cert','photo','other')),
  mime_type text,
  size_bytes bigint,
  ocr_job_id uuid,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index attachments_row_idx on attachments (inspection_row_id);
create index attachments_log_idx on attachments (inspection_log_id);

-- ============================================================
-- 6) ai_extraction_jobs (Vision 추출 결과)
-- ============================================================
create table ai_extraction_jobs (
  id uuid primary key default gen_random_uuid(),
  attachment_id uuid not null references attachments(id) on delete cascade,
  provider text not null,
  model_name text not null,
  prompt_version text,
  status text not null default 'pending' check (status in ('pending','done','failed','low_confidence')),
  raw_response jsonb,
  parsed_fields jsonb,
  confidence numeric,
  applied_to_row_id uuid references inspection_rows(id) on delete set null,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  token_cost_usd numeric,
  latency_ms int,
  error_message text,
  created_at timestamptz not null default now()
);

create index ai_jobs_attachment_idx on ai_extraction_jobs (attachment_id);
create index ai_jobs_status_idx on ai_extraction_jobs (status);

-- ai_extraction_id FK 는 ai_extraction_jobs 만든 후 추가
alter table inspection_rows
  add constraint inspection_rows_ai_fk
  foreign key (ai_extraction_id) references ai_extraction_jobs(id) on delete set null;

alter table attachments
  add constraint attachments_ocr_fk
  foreign key (ocr_job_id) references ai_extraction_jobs(id) on delete set null;

-- ============================================================
-- 7) deviations (이탈조치)
-- ============================================================
create table deviations (
  id uuid primary key default gen_random_uuid(),
  inspection_log_id uuid not null references inspection_logs(id) on delete cascade,
  inspection_row_id uuid references inspection_rows(id) on delete set null,
  deviation_date date not null,
  deviation_content text not null,
  corrective_action text,
  actor_user_id uuid references auth.users(id),
  actor_name text,
  created_at timestamptz not null default now()
);

create index deviations_log_idx on deviations (inspection_log_id);

-- ============================================================
-- 8) audit_logs (변경이력 - write-once)
-- ============================================================
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  action text not null check (action in ('create','update','approve','reject','reopen','provider_change','login','logout')),
  actor_user_id uuid references auth.users(id),
  actor_name text,
  before_data jsonb,
  after_data jsonb,
  reason text,
  ip_address inet,
  user_agent text,
  at timestamptz not null default now()
);

create index audit_logs_entity_idx on audit_logs (entity_type, entity_id, at desc);
create index audit_logs_actor_idx on audit_logs (actor_user_id, at desc);

-- ============================================================
-- 9) ai_provider_configs (AI 모델 설정 + 암호화된 API 키)
-- ============================================================
create table ai_provider_configs (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('claude','openai','gemini','nvidia-nemotron','nvidia-nemoretriever')),
  display_name text,
  model_name text not null,
  api_key_encrypted text not null,  -- AES-256-GCM ciphertext (base64)
  api_key_iv text not null,          -- IV (base64)
  api_key_tag text not null,         -- Auth tag (base64)
  base_url text,
  is_active boolean not null default false,
  is_default boolean not null default false,
  ocr_mode text not null default 'direct' check (ocr_mode in ('direct','ocr-then-llm')),
  paired_llm_provider_id uuid references ai_provider_configs(id) on delete set null,
  last_tested_at timestamptz,
  last_test_result text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index ai_provider_configs_one_active_idx
  on ai_provider_configs ((true)) where is_active = true;

create trigger ai_provider_configs_updated before update on ai_provider_configs
  for each row execute function set_updated_at();

create trigger profiles_updated before update on profiles
  for each row execute function set_updated_at();

-- ============================================================
-- RLS 활성화
-- ============================================================
alter table profiles enable row level security;
alter table form_templates enable row level security;
alter table inspection_logs enable row level security;
alter table inspection_rows enable row level security;
alter table attachments enable row level security;
alter table ai_extraction_jobs enable row level security;
alter table deviations enable row level security;
alter table audit_logs enable row level security;
alter table ai_provider_configs enable row level security;

-- ============================================================
-- profiles RLS
-- ============================================================
create policy profiles_self_select on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_self_update on profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = current_role_name());
create policy profiles_admin_all on profiles for all using (is_admin()) with check (is_admin());

-- ============================================================
-- form_templates RLS
-- ============================================================
create policy form_templates_read on form_templates for select using (auth.role() = 'authenticated');
create policy form_templates_admin_write on form_templates for all using (is_admin()) with check (is_admin());

-- ============================================================
-- inspection_logs RLS
-- ============================================================
create policy logs_read on inspection_logs for select using (auth.role() = 'authenticated');

create policy logs_insert on inspection_logs for insert with check (
  auth.role() = 'authenticated' and owner_user_id = auth.uid()
);

create policy logs_update_writer on inspection_logs for update using (
  auth.role() = 'authenticated' and (
    is_admin() or
    (is_approver_or_admin() and status <> 'approved') or
    (owner_user_id = auth.uid() and status = 'draft')
  )
) with check (
  is_admin() or
  (is_approver_or_admin() and status <> 'approved') or
  (owner_user_id = auth.uid() and status = 'draft')
);

create policy logs_delete_admin on inspection_logs for delete using (is_admin());

-- ============================================================
-- inspection_rows RLS
-- ============================================================
create policy rows_read on inspection_rows for select using (auth.role() = 'authenticated');

create policy rows_insert on inspection_rows for insert with check (
  auth.role() = 'authenticated' and exists (
    select 1 from inspection_logs il
    where il.id = inspection_log_id
      and (is_admin() or is_approver_or_admin() or il.owner_user_id = auth.uid())
      and il.status <> 'approved'
  )
);

create policy rows_update on inspection_rows for update using (
  exists (
    select 1 from inspection_logs il
    where il.id = inspection_log_id
      and (is_admin() or (il.status <> 'approved' and (is_approver_or_admin() or il.owner_user_id = auth.uid())))
  )
);

create policy rows_delete on inspection_rows for delete using (is_admin());

-- ============================================================
-- attachments RLS
-- ============================================================
create policy attachments_read on attachments for select using (auth.role() = 'authenticated');
create policy attachments_insert on attachments for insert with check (auth.role() = 'authenticated' and uploaded_by = auth.uid());
create policy attachments_delete_admin on attachments for delete using (is_admin());

-- ============================================================
-- ai_extraction_jobs RLS
-- ============================================================
create policy ai_jobs_read on ai_extraction_jobs for select using (auth.role() = 'authenticated');
create policy ai_jobs_insert on ai_extraction_jobs for insert with check (auth.role() = 'authenticated');
create policy ai_jobs_update on ai_extraction_jobs for update using (auth.role() = 'authenticated');

-- ============================================================
-- deviations RLS
-- ============================================================
create policy deviations_read on deviations for select using (auth.role() = 'authenticated');
create policy deviations_insert on deviations for insert with check (auth.role() = 'authenticated' and actor_user_id = auth.uid());
create policy deviations_update on deviations for update using (actor_user_id = auth.uid() or is_admin());
create policy deviations_delete on deviations for delete using (is_admin());

-- ============================================================
-- audit_logs RLS (write-once)
-- ============================================================
create policy audit_read on audit_logs for select using (is_approver_or_admin());
create policy audit_insert on audit_logs for insert with check (auth.role() = 'authenticated');
-- UPDATE / DELETE 정책 없음 → 누구도 못함

-- ============================================================
-- ai_provider_configs RLS (admin 전용 + api_key 컬럼은 view로 분리하지 않고 RLS로만 보호)
-- 주의: api_key_encrypted 자체는 암호문이지만, admin만 보게 정책 강제
-- ============================================================
create policy ai_provider_admin on ai_provider_configs for all using (is_admin()) with check (is_admin());

-- ============================================================
-- Storage bucket 'attachments' (private)
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments', 'attachments', false, 10485760,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
) on conflict (id) do nothing;

-- Storage RLS 정책
create policy "attachments_upload_authenticated" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attachments' and (auth.uid())::text = (storage.foldername(name))[1]);

create policy "attachments_read_authenticated" on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments');

create policy "attachments_delete_admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'attachments' and is_admin());

-- ============================================================
-- Seed: 병용식품-HP-01 양식
-- ============================================================
insert into form_templates (code, name, version, field_schema, print_layout_key, effective_from, is_active) values (
  '병용식품-HP-01',
  '원·부자재·포장재·입고 육안점검일지',
  1,
  jsonb_build_object(
    'columns', jsonb_build_array(
      jsonb_build_object('key','receive_date','label','입고일','type','date','required',true),
      jsonb_build_object('key','item_name','label','품명','type','text','required',true),
      jsonb_build_object('key','supplier','label','입고업체','type','text','required',true),
      jsonb_build_object('key','quantity_kg','label','입고량(kg)','type','number','required',true),
      jsonb_build_object('key','manufacture_date','label','제조일','type','date','required',true),
      jsonb_build_object('key','expiration_date','label','유통기한','type','date','required',true),
      jsonb_build_object('key','visual_appearance','label','성상','type','OX','required',true),
      jsonb_build_object('key','visual_odor','label','이미이취','type','OX','required',true),
      jsonb_build_object('key','visual_color','label','색택','type','OX','required',true),
      jsonb_build_object('key','visual_cleanliness','label','청결상태','type','OX','required',true),
      jsonb_build_object('key','vehicle_temp','label','차량온도','type','text','required',true,'helper','상온 또는 ℃ 숫자'),
      jsonb_build_object('key','has_test_report','label','시험성적서','type','boolean','required',true),
      jsonb_build_object('key','judgment','label','판정','type','enum','enum_values',jsonb_build_array('적합','부적합'),'required',true)
    )
  ),
  'HP01',
  '2024-01-02',
  true
) on conflict (code) do nothing;
