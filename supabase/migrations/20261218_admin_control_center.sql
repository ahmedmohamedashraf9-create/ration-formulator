-- علفة رابح | Alfet Rabeh — لوحة الإدارة الشاملة (v2.10)
-- التاريخ: 2026-12-18
-- التشغيل: Supabase Dashboard → SQL Editor → الصق الملف كاملاً → Run.
-- آمن للتشغيل أكثر من مرة (IF NOT EXISTS / CREATE OR REPLACE / DROP … IF EXISTS).
--
-- كل صلاحية إدارية تُفرض داخل دالة security definer تبدأ بفحص is_admin للحساب المستدعي.
-- لا service_role ولا أرقام هواتف في هذا الملف أو في التطبيق.

begin;

-- ═══════════════════════════════════════════════════════════════════════
-- 1) تطوير جدول الملفات الشخصية
-- ═══════════════════════════════════════════════════════════════════════
alter table public.profiles
  add column if not exists is_admin boolean not null default false,
  add column if not exists admin_note text null,
  add column if not exists plan text null,
  add column if not exists expires_at timestamptz null,
  add column if not exists subscription_started_at timestamptz null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_admin_note_check'
  ) then
    alter table public.profiles
      add constraint profiles_admin_note_check check (admin_note is null or char_length(admin_note) <= 300);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_plan_check'
  ) then
    alter table public.profiles
      add constraint profiles_plan_check check (plan is null or plan in ('monthly', 'yearly', 'lifetime'));
  end if;
end $$;

-- الحسابان الدائمان: أدمن + طبيب موثّق
update public.profiles
set is_admin = true, is_verified_vet = true
where lower(email) in ('ahmedmohamedashraf9@gmail.com', 'samahrabeh612@gmail.com');

-- حارس: المستخدم العادي لا يعدّل is_admin ولا is_verified_vet ولا admin_note ولا الاشتراك
create or replace function public.profiles_guard_admin_fields()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('postgres', 'supabase_admin', 'service_role') then
    if new.is_admin is distinct from old.is_admin then
      new.is_admin := old.is_admin;
    end if;
    if new.is_verified_vet is distinct from old.is_verified_vet then
      new.is_verified_vet := old.is_verified_vet;
    end if;
    if new.admin_note is distinct from old.admin_note then
      new.admin_note := old.admin_note;
    end if;
    if new.is_subscribed is distinct from old.is_subscribed
       or new.plan is distinct from old.plan
       or new.expires_at is distinct from old.expires_at
       or new.trial_used is distinct from old.trial_used then
      new.is_subscribed := old.is_subscribed;
      new.plan := old.plan;
      new.expires_at := old.expires_at;
      new.trial_used := old.trial_used;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_admin_fields on public.profiles;
create trigger profiles_guard_admin_fields
  before update on public.profiles
  for each row execute function public.profiles_guard_admin_fields();

revoke update (is_admin, admin_note, is_verified_vet) on public.profiles from anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 2) إعدادات الموقع (البانر)
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (key, value)
values ('announcement', '{"enabled": false, "text": "", "type": "info", "link_tab": ""}'::jsonb)
on conflict (key) do nothing;

alter table public.site_settings enable row level security;

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;

drop policy if exists site_settings_public_announcement on public.site_settings;
create policy site_settings_public_announcement on public.site_settings
  for select to anon, authenticated
  using (key = 'announcement');

-- لا سياسة كتابة: التعديل فقط عبر admin_update_announcement (security definer).

-- ═══════════════════════════════════════════════════════════════════════
-- 3) سجل العمليات الإدارية
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  admin_email text not null,
  action text not null,
  target_type text not null check (target_type in ('profile', 'outbreak_report', 'site_settings')),
  target_id text null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 4) الدوال الإدارية
-- ═══════════════════════════════════════════════════════════════════════

-- فحص الأدمن الموحّد + تسجيل الإجراء
create or replace function public.admin_require()
returns public.profiles
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return me;
end;
$$;

create or replace function public.admin_log(
  p_action text,
  p_target_type text,
  p_target_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, details)
  values (me.id, coalesce(me.email, ''), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

-- ── نظرة عامة ─────────────────────────────────────────────────────────
create or replace function public.admin_get_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  me public.profiles;
  result jsonb;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'new_users_7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'new_users_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'active_subscribers', (select count(*) from public.profiles where is_subscribed
                            and (plan = 'lifetime' or expires_at is null or expires_at > now())),
    'monthly_count', (select count(*) from public.profiles where plan = 'monthly' and is_subscribed
                       and (expires_at is null or expires_at > now())),
    'yearly_count', (select count(*) from public.profiles where plan = 'yearly' and is_subscribed
                      and (expires_at is null or expires_at > now())),
    'lifetime_count', (select count(*) from public.profiles where plan = 'lifetime' and is_subscribed),
    'expiring_7d', (select count(*) from public.profiles where is_subscribed and expires_at is not null
                     and expires_at > now() and expires_at <= now() + interval '7 days'),
    'expired_count', (select count(*) from public.profiles where expires_at is not null and expires_at <= now()),
    'trial_used_count', (select count(*) from public.profiles where coalesce(trial_used, 0) > 0),
    'verified_vets', (select count(*) from public.profiles where is_verified_vet),
    'total_saved_rations', (select count(*) from public.saved_rations),
    'pending_reports', (select count(*) from public.outbreak_reports where moderation_status = 'pending'),
    'approved_reports', (select count(*) from public.outbreak_reports where moderation_status = 'approved'),
    'rejected_reports', (select count(*) from public.outbreak_reports where moderation_status = 'rejected'),
    'top_governorates', coalesce((
      select jsonb_agg(jsonb_build_object('governorate', g, 'count', c) order by c desc)
      from (
        select g, count(*) as c from (
          select governorate as g from public.saved_rations where governorate is not null and governorate <> ''
          union all
          select governorate as g from public.outbreak_reports where governorate is not null and governorate <> ''
        ) x
        group by g
        order by count(*) desc
        limit 8
      ) y
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

-- ── المستخدمون ────────────────────────────────────────────────────────
create or replace function public.admin_list_profiles(p_search text default '', p_filter text default 'all')
returns table (
  id uuid,
  email text,
  is_subscribed boolean,
  plan text,
  expires_at timestamptz,
  trial_used integer,
  is_verified_vet boolean,
  is_admin boolean,
  admin_note text,
  saved_rations_count bigint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
declare
  me public.profiles;
  s text := lower(coalesce(p_search, ''));
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select p.id, p.email, p.is_subscribed, p.plan, p.expires_at, p.trial_used,
         p.is_verified_vet, p.is_admin, p.admin_note,
         (select count(*) from public.saved_rations r where r.user_id = p.id) as saved_rations_count,
         p.created_at
  from public.profiles p
  where (s = '' or lower(coalesce(p.email, '')) like '%' || s || '%')
    and (
      p_filter = 'all'
      or (p_filter = 'active' and p.is_subscribed and (p.plan = 'lifetime' or p.expires_at is null or p.expires_at > now()))
      or (p_filter = 'expiring_7d' and p.is_subscribed and p.expires_at is not null
          and p.expires_at > now() and p.expires_at <= now() + interval '7 days')
      or (p_filter = 'expired' and p.expires_at is not null and p.expires_at <= now())
      or (p_filter = 'trial' and coalesce(p.trial_used, 0) > 0)
      or (p_filter = 'vets' and p.is_verified_vet)
      or (p_filter = 'admins' and p.is_admin)
    )
  order by p.created_at desc
  limit 500;
end;
$$;

-- ── الاشتراكات ────────────────────────────────────────────────────────
create or replace function public.admin_activate_subscription(
  p_user_id uuid,
  p_plan text,
  p_days_override integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  target public.profiles;
  new_expires timestamptz;
  days int;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.profiles where id = p_user_id;
  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if target.is_admin and p_plan = 'cancel' then
    raise exception 'cannot_cancel_admin' using errcode = 'P0001';
  end if;

  if p_plan = 'monthly' then
    days := coalesce(p_days_override, 30);
    new_expires := now() + make_interval(days => days);
    update public.profiles
      set is_subscribed = true, plan = 'monthly', expires_at = new_expires,
          subscription_started_at = coalesce(subscription_started_at, now())
      where id = p_user_id;
  elsif p_plan = 'yearly' then
    days := coalesce(p_days_override, 365);
    new_expires := now() + make_interval(days => days);
    update public.profiles
      set is_subscribed = true, plan = 'yearly', expires_at = new_expires,
          subscription_started_at = coalesce(subscription_started_at, now())
      where id = p_user_id;
  elsif p_plan = 'lifetime' then
    new_expires := null;
    update public.profiles
      set is_subscribed = true, plan = 'lifetime', expires_at = null,
          subscription_started_at = coalesce(subscription_started_at, now())
      where id = p_user_id;
  elsif p_plan = 'extend' then
    days := coalesce(p_days_override, 7);
    new_expires := greatest(coalesce(target.expires_at, now()), now()) + make_interval(days => days);
    update public.profiles
      set is_subscribed = true, expires_at = new_expires
      where id = p_user_id;
  elsif p_plan = 'reset_trial' then
    new_expires := target.expires_at;
    update public.profiles set trial_used = 0 where id = p_user_id;
  elsif p_plan = 'cancel' then
    new_expires := target.expires_at;
    update public.profiles set is_subscribed = false, plan = null where id = p_user_id;
  else
    raise exception 'invalid_plan' using errcode = 'P0001';
  end if;

  perform public.admin_log(
    'subscription_' || p_plan,
    'profile',
    p_user_id::text,
    jsonb_build_object('plan', p_plan, 'days', days, 'expires_at', new_expires, 'email', target.email)
  );

  return jsonb_build_object('user_id', p_user_id, 'plan', p_plan, 'expires_at', new_expires);
end;
$$;

-- ── توثيق الطبيب ──────────────────────────────────────────────────────
create or replace function public.admin_set_verified_vet(p_user_id uuid, p_verified boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  target public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.profiles where id = p_user_id;
  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  update public.profiles set is_verified_vet = coalesce(p_verified, false) where id = p_user_id;

  perform public.admin_log(
    case when coalesce(p_verified, false) then 'vet_verified' else 'vet_unverified' end,
    'profile',
    p_user_id::text,
    jsonb_build_object('email', target.email)
  );

  return jsonb_build_object('user_id', p_user_id, 'is_verified_vet', coalesce(p_verified, false));
end;
$$;

-- ── ملاحظة إدارية ─────────────────────────────────────────────────────
create or replace function public.admin_update_note(p_user_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  target public.profiles;
  clean text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.profiles where id = p_user_id;
  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if clean is not null and char_length(clean) > 300 then
    raise exception 'note_too_long' using errcode = 'P0001';
  end if;

  update public.profiles set admin_note = clean where id = p_user_id;
  perform public.admin_log('admin_note_updated', 'profile', p_user_id::text,
                           jsonb_build_object('email', target.email, 'note', clean));

  return jsonb_build_object('user_id', p_user_id, 'admin_note', clean);
end;
$$;

-- ── بلاغات الرادار ────────────────────────────────────────────────────
create or replace function public.admin_list_outbreak_reports(
  p_status text default 'pending',
  p_governorate text default ''
)
returns table (
  id uuid,
  reporter_email text,
  governorate text,
  district text,
  status_type text,
  disease_category text,
  approx_cases text,
  notes text,
  zone_lat numeric,
  zone_lng numeric,
  zone_radius_km integer,
  moderation_status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select r.id, p.email, r.governorate, r.district, r.status_type, r.disease_category,
         r.approx_cases, r.notes, r.zone_lat, r.zone_lng, r.zone_radius_km,
         r.moderation_status, r.created_at
  from public.outbreak_reports r
  left join public.profiles p on p.id = r.reporter_id
  where (coalesce(p_status, 'all') = 'all' or r.moderation_status = p_status)
    and (coalesce(p_governorate, '') = '' or r.governorate = p_governorate)
  order by r.created_at desc
  limit 300;
end;
$$;

create or replace function public.admin_moderate_outbreak_report(p_report_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  target public.outbreak_reports;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.outbreak_reports where id = p_report_id;
  if target.id is null then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;

  if p_action = 'delete' then
    delete from public.outbreak_reports where id = p_report_id;
  elsif p_action in ('approved', 'rejected') then
    update public.outbreak_reports set moderation_status = p_action where id = p_report_id;
  else
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;

  perform public.admin_log('report_' || p_action, 'outbreak_report', p_report_id::text,
                           jsonb_build_object('governorate', target.governorate, 'status', target.status_type));

  return jsonb_build_object('report_id', p_report_id, 'action', p_action);
end;
$$;

-- ── مختبر الأسعار (أدمن فقط) ──────────────────────────────────────────
create or replace function public.admin_get_price_insights(
  p_days integer default 30,
  p_governorate text default ''
)
returns table (
  ingredient_id text,
  samples bigint,
  median_price numeric,
  min_price numeric,
  max_price numeric
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select kv.key,
         count(*)::bigint as samples,
         (percentile_cont(0.5) within group (order by (kv.value)::numeric))::numeric as median_price,
         min((kv.value)::numeric) as min_price,
         max((kv.value)::numeric) as max_price
  from public.saved_rations r
  cross join lateral jsonb_each_text(r.ingredient_prices) as kv
  where (coalesce(p_days, 0) <= 0 or r.updated_at >= now() - make_interval(days => coalesce(p_days, 30)))
    and (coalesce(p_governorate, '') = '' or r.governorate = p_governorate)
    and kv.value ~ '^[0-9]+(\.[0-9]+)?$'
  group by kv.key
  order by count(*) desc
  limit 200;
end;
$$;

-- ── البانر ────────────────────────────────────────────────────────────
create or replace function public.admin_update_announcement(
  p_enabled boolean,
  p_text text,
  p_type text,
  p_link_tab text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  payload jsonb;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  payload := jsonb_build_object(
    'enabled', coalesce(p_enabled, false),
    'text', left(coalesce(p_text, ''), 300),
    'type', case when p_type in ('info', 'warning', 'offer') then p_type else 'info' end,
    'link_tab', case when p_link_tab in ('calc', 'consult', 'radar', 'saved', 'refs') then p_link_tab else '' end
  );

  insert into public.site_settings (key, value, updated_at)
  values ('announcement', payload, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  perform public.admin_log('announcement_updated', 'site_settings', 'announcement', payload);

  return payload;
end;
$$;

-- ── سجل العمليات ──────────────────────────────────────────────────────
create or replace function public.admin_list_audit_log(p_limit integer default 50)
returns table (
  id uuid,
  admin_email text,
  action text,
  target_type text,
  target_id text,
  details jsonb,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
#variable_conflict use_column
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and is_admin = true;
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select l.id, l.admin_email, l.action, l.target_type, l.target_id, l.details, l.created_at
  from public.admin_audit_log l
  order by l.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════
-- 5) الصلاحيات: لا شيء لـ anon، والتنفيذ لـ authenticated فقط
-- ═══════════════════════════════════════════════════════════════════════
revoke all on function public.admin_require() from public, anon;
revoke all on function public.admin_log(text, text, text, jsonb) from public, anon;
revoke all on function public.admin_get_overview() from public, anon;
revoke all on function public.admin_list_profiles(text, text) from public, anon;
revoke all on function public.admin_activate_subscription(uuid, text, integer) from public, anon;
revoke all on function public.admin_set_verified_vet(uuid, boolean) from public, anon;
revoke all on function public.admin_update_note(uuid, text) from public, anon;
revoke all on function public.admin_list_outbreak_reports(text, text) from public, anon;
revoke all on function public.admin_moderate_outbreak_report(uuid, text) from public, anon;
revoke all on function public.admin_get_price_insights(integer, text) from public, anon;
revoke all on function public.admin_update_announcement(boolean, text, text, text) from public, anon;
revoke all on function public.admin_list_audit_log(integer) from public, anon;

grant execute on function public.admin_require() to authenticated;
grant execute on function public.admin_log(text, text, text, jsonb) to authenticated;
grant execute on function public.admin_get_overview() to authenticated;
grant execute on function public.admin_list_profiles(text, text) to authenticated;
grant execute on function public.admin_activate_subscription(uuid, text, integer) to authenticated;
grant execute on function public.admin_set_verified_vet(uuid, boolean) to authenticated;
grant execute on function public.admin_update_note(uuid, text) to authenticated;
grant execute on function public.admin_list_outbreak_reports(text, text) to authenticated;
grant execute on function public.admin_moderate_outbreak_report(uuid, text) to authenticated;
grant execute on function public.admin_get_price_insights(integer, text) to authenticated;
grant execute on function public.admin_update_announcement(boolean, text, text, text) to authenticated;
grant execute on function public.admin_list_audit_log(integer) to authenticated;

commit;

-- ═══════════════════════════════════════════════════════════════════════
-- 6) أوامر جاهزة للأدمن (لو احتاجها من SQL Editor لاحقاً)
-- ═══════════════════════════════════════════════════════════════════════
-- لمنح صلاحية أدمن لحساب:
-- update public.profiles set is_admin = true where lower(email) = 'someone@example.com';
-- لسحبها:
-- update public.profiles set is_admin = false where lower(email) = 'someone@example.com';
