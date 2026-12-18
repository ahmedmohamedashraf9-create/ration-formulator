-- علفة رابح | Alfet Rabeh — الرادار الوبائي الوقائي (v2.9)
-- التاريخ: 2026-12-18
-- التشغيل: Supabase Dashboard → SQL Editor → الصق الملف كاملاً → Run.
-- آمن للتشغيل أكثر من مرة (IF NOT EXISTS / DROP … IF EXISTS / CREATE OR REPLACE).
--
-- الخصوصية خط أحمر في هذا الملف:
--   • لا يوجد عمود لاسم المزرعة أو اسم صاحبها.
--   • الموقع الجغرافي محافظة + مركز/نطاق تقريبي فقط، والإحداثيات تُقرَّب لمنزلتين عشريتين.
--   • لا يقرأ أحد صفوف البلاغات الخام إلا صاحبها؛ والجمهور يرى تجميعاً معتمداً بلا هوية.

begin;

-- ═══════════════════════════════════════════════════════════════════════
-- 1) توثيق الطبيب البيطري على جدول الملفات الشخصية
-- ═══════════════════════════════════════════════════════════════════════
alter table public.profiles
  add column if not exists is_verified_vet boolean not null default false;

-- المستخدم لا يملك تعديل عمود التوثيق: سحب صلاحية العمود + حارس على مستوى الصف.
revoke update (is_verified_vet) on public.profiles from anon, authenticated;

create or replace function public.profiles_guard_is_verified_vet()
returns trigger
language plpgsql
as $$
begin
  -- current_user هنا هو الدور الفعّال للطلب: authenticated للمستخدمين، postgres لـ SQL Editor،
  -- و service_role للعمليات الإدارية. أي دور آخر لا يستطيع تغيير عمود التوثيق.
  if new.is_verified_vet is distinct from old.is_verified_vet
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    new.is_verified_vet := old.is_verified_vet;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_is_verified_vet on public.profiles;
create trigger profiles_guard_is_verified_vet
  before update on public.profiles
  for each row execute function public.profiles_guard_is_verified_vet();

-- ═══════════════════════════════════════════════════════════════════════
-- 2) جدول البلاغات الوبائية (بيانات غير معرِّفة + نطاق جغرافي مقرَّب)
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.outbreak_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  governorate text not null check (char_length(trim(governorate)) between 2 and 60),
  district text null check (district is null or char_length(district) <= 80),
  status_type text not null check (status_type in ('stable', 'suspected_outbreak')),
  disease_category text null check (
    disease_category is null
    or disease_category in ('fmd', 'lsd', 'respiratory', 'three_day_fever', 'diarrhea', 'mastitis', 'other')
  ),
  approx_cases text null check (approx_cases is null or approx_cases in ('1-5', '6-20', '20+')),
  notes text null check (notes is null or char_length(notes) <= 300),
  -- نطاق الزون: إحداثيات مقرَّبة لمنزلتين عشريتين (~1.1 كم) + نصف قطر تقريبي بالكيلومتر
  zone_lat numeric(5, 2) null check (zone_lat is null or zone_lat between 22 and 32),
  zone_lng numeric(5, 2) null check (zone_lng is null or zone_lng between 24 and 37),
  zone_radius_km integer not null default 5 check (zone_radius_km between 1 and 50),
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  -- قيد العمل: أي «اشتباه مرض» لازم يحدد نوع الاشتباه
  constraint outbreak_reports_suspected_needs_disease
    check (status_type <> 'suspected_outbreak' or disease_category is not null)
);

-- إضافة الأعمدة لو كان الجدول موجوداً من نسخة سابقة بدونها
alter table public.outbreak_reports
  add column if not exists zone_lat numeric(5, 2) null,
  add column if not exists zone_lng numeric(5, 2) null,
  add column if not exists zone_radius_km integer not null default 5;

-- ═══════════════════════════════════════════════════════════════════════
-- 3) الفهارس
-- ═══════════════════════════════════════════════════════════════════════
create index if not exists outbreak_reports_moderation_created_idx
  on public.outbreak_reports (moderation_status, created_at desc);
create index if not exists outbreak_reports_reporter_created_idx
  on public.outbreak_reports (reporter_id, created_at desc);

-- ═══════════════════════════════════════════════════════════════════════
-- 4) RLS صارم
--    ملاحظة: بدون force row level security عمداً، حتى تستطيع الدالة المجمّعة
--    (security definer ومملوكة لـ postgres) قراءة البلاغات المعتمدة فقط وتجميعها
--    بلا أي معلومة تعريفية. كل وصول من anon/authenticated يمرّ على RLS أدناه.
-- ═══════════════════════════════════════════════════════════════════════
alter table public.outbreak_reports enable row level security;

revoke all on public.outbreak_reports from anon;
revoke all on public.outbreak_reports from authenticated;
grant select, insert on public.outbreak_reports to authenticated;

-- القراءة: صاحب البلاغ فقط (لا أحد يرى reporter_id أو notes لغيره)
drop policy if exists outbreak_reports_select_own on public.outbreak_reports;
create policy outbreak_reports_select_own on public.outbreak_reports
  for select to authenticated
  using (auth.uid() = reporter_id);

-- الإدخال: طبيب موثّق فقط، وباسمه هو
drop policy if exists outbreak_reports_insert_verified_vet on public.outbreak_reports;
create policy outbreak_reports_insert_verified_vet on public.outbreak_reports
  for insert to authenticated
  with check (
    auth.uid() = reporter_id
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_verified_vet = true
    )
  );

-- لا توجد سياسة تحديث أو حذف: البلاغ لا يُعدَّل ولا يُحذف من التطبيق إطلاقاً،
-- وتغيير حالة المراجعة مسؤولية الإدارة فقط.

-- ═══════════════════════════════════════════════════════════════════════
-- 5) دالة القراءة العامة المجمّعة والمجهولة الهوية
-- ═══════════════════════════════════════════════════════════════════════
create or replace function public.get_approved_outbreak_alerts(p_days int default 30)
returns table (
  governorate text,
  district text,
  zone_lat numeric,
  zone_lng numeric,
  zone_radius_km integer,
  disease_category text,
  report_count bigint,
  latest_report_date timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select
    r.governorate,
    r.district,
    r.zone_lat,
    r.zone_lng,
    max(r.zone_radius_km)::integer as zone_radius_km,
    r.disease_category,
    count(*)::bigint as report_count,
    max(r.created_at) as latest_report_date
  from public.outbreak_reports r
  where r.moderation_status = 'approved'
    and r.status_type = 'suspected_outbreak'
    and r.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
  group by r.governorate, r.district, r.zone_lat, r.zone_lng, r.disease_category
  order by max(r.created_at) desc;
$$;

revoke all on function public.get_approved_outbreak_alerts(int) from public;
grant execute on function public.get_approved_outbreak_alerts(int) to anon, authenticated;

commit;

-- ═══════════════════════════════════════════════════════════════════════
-- 6) أوامر جاهزة للأدمن (نفّذها يدوياً من SQL Editor عند الحاجة)
-- ═══════════════════════════════════════════════════════════════════════

-- لتوثيق طبيب بيطري (استبدل البريد ببريد الطبيب المسجّل في profiles):
-- update public.profiles set is_verified_vet = true where lower(email) = 'vet@example.com';

-- لإلغاء توثيق طبيب:
-- update public.profiles set is_verified_vet = false where lower(email) = 'vet@example.com';

-- لاعتماد بلاغ بعد المراجعة:
-- update public.outbreak_reports set moderation_status = 'approved' where id = '<uuid>';

-- لرفض بلاغ:
-- update public.outbreak_reports set moderation_status = 'rejected' where id = '<uuid>';

-- لعرض البلاغات المنتظرة للمراجعة (بدون بيانات تعريفية زائدة):
-- select id, governorate, district, status_type, disease_category, approx_cases, zone_lat, zone_lng, created_at
-- from public.outbreak_reports where moderation_status = 'pending' order by created_at;
