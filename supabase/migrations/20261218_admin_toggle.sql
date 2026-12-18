-- ═══════════════════════════════════════════════════════════════════════
-- زرار الأدمن: تفويض/سحب صلاحية الإدارة — للمشرف الأعلى وحده
-- (حساب أحمد). د. سماح أدمن لكن ما تقدرش تمنح أو تسحب إدارة.
-- ═══════════════════════════════════════════════════════════════════════

-- هل المستدعي هو المشرف الأعلى؟ (بيتحسب في السيرفر، الواجهة بتقرأ العلم بس)
create or replace function public.admin_is_super()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce((
    select lower(coalesce(p.email, '')) = 'ahmedmohamedashraf9@gmail.com'
    from public.profiles p
    where p.id = auth.uid() and coalesce(p.is_admin, false)
  ), false);
$$;

create or replace function public.admin_set_admin(p_user_id uuid, p_is_admin boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  target public.profiles;
  previous boolean;
  admins int;
begin
  -- 1) أدمن + مشرف أعلى، وإلا ممنوع
  select * into me from public.profiles where id = auth.uid();
  if me.id is null
     or coalesce(me.is_admin, false) is not true
     or lower(coalesce(me.email, '')) <> 'ahmedmohamedashraf9@gmail.com' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.profiles where id = p_user_id;
  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0001';
  end if;

  previous := coalesce(target.is_admin, false);

  -- 2) ما ينفعش المشرف يغيّر صلاحيته بنفسه
  if p_user_id = me.id then
    raise exception 'cannot_change_own_admin' using errcode = 'P0001';
  end if;

  -- 3) مفيش تغيير فعلي → ما نسجّلش سطر في السجل
  if previous = coalesce(p_is_admin, false) then
    return jsonb_build_object('user_id', p_user_id, 'is_admin', previous, 'changed', false);
  end if;

  -- 4) ما ينفعش نسيبه من غير أدمن واحد على الأقل
  if previous and not p_is_admin then
    select count(*) into admins from public.profiles where coalesce(is_admin, false);
    if admins <= 1 then
      raise exception 'last_admin' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles set is_admin = p_is_admin where id = p_user_id;

  perform public.admin_log(
    case when p_is_admin then 'admin_granted' else 'admin_revoked' end,
    'profile',
    p_user_id::text,
    jsonb_build_object('previous', previous, 'new', p_is_admin, 'email', target.email)
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'is_admin', p_is_admin,
    'changed', true,
    'previous', previous
  );
end;
$$;

revoke all on function public.admin_is_super() from public, anon;
revoke all on function public.admin_set_admin(uuid, boolean) from public, anon;
grant execute on function public.admin_is_super() to authenticated;
grant execute on function public.admin_set_admin(uuid, boolean) to authenticated;
