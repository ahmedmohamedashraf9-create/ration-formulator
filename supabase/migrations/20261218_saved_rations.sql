-- علفة رابح | Alfet Rabeh — جدول الخلطات المحفوظة (My Rations)
-- التاريخ: 2026-12-18
-- التشغيل: Supabase Dashboard → SQL Editor → الصق الملف كاملاً → Run.
-- آمن للتشغيل أكثر من مرة (IF NOT EXISTS / DROP POLICY IF EXISTS).

create extension if not exists pgcrypto;

create table if not exists public.saved_rations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category_id text not null,
  governorate text null,
  ingredient_prices jsonb not null default '{}'::jsonb,
  enabled_ingredients jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists saved_rations_user_updated_idx on public.saved_rations (user_id, updated_at desc);
create index if not exists saved_rations_created_idx on public.saved_rations (created_at desc);

-- updated_at يتحدّث تلقائياً عند أي تعديل
create or replace function public.saved_rations_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists saved_rations_touch on public.saved_rations;
create trigger saved_rations_touch
  before update on public.saved_rations
  for each row execute function public.saved_rations_touch_updated_at();

-- ── RLS: كل مستخدم يرى صفوفه فقط، و anon ممنوع تماماً ──
alter table public.saved_rations enable row level security;
alter table public.saved_rations force row level security;

drop policy if exists saved_rations_select_own on public.saved_rations;
create policy saved_rations_select_own on public.saved_rations
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists saved_rations_insert_own on public.saved_rations;
create policy saved_rations_insert_own on public.saved_rations
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists saved_rations_update_own on public.saved_rations;
create policy saved_rations_update_own on public.saved_rations
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists saved_rations_delete_own on public.saved_rations;
create policy saved_rations_delete_own on public.saved_rations
  for delete to authenticated using (auth.uid() = user_id);

-- لا صلاحيات لـ anon على الإطلاق (السياسات وحدها لا تكفي: نسحب الصلاحيات نفسها)
revoke all on public.saved_rations from anon;
revoke all on public.saved_rations from public;
grant select, insert, update, delete on public.saved_rations to authenticated;
