-- 새 사용자 가입 시 profiles 자동 생성이 RLS에 막히는 문제 수정
-- 원인: profiles 테이블에 INSERT 정책이 없어서 security definer 트리거도 차단됨

-- 1) profiles INSERT 정책 추가 (본인 ID로만 가능)
drop policy if exists profiles_self_insert on profiles;
create policy profiles_self_insert on profiles for insert with check (id = auth.uid());

-- 2) supabase_auth_admin role에 명시적 권한 부여 (Supabase 공식 패턴)
--    트리거는 auth.users에 INSERT 시 supabase_auth_admin 컨텍스트로 실행됨
grant usage on schema public to supabase_auth_admin;
grant insert, select on public.profiles to supabase_auth_admin;
grant execute on function public.handle_new_user() to supabase_auth_admin;

-- 3) 함수 재정의 (search_path 명시)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', new.email));
  return new;
end;
$$;
