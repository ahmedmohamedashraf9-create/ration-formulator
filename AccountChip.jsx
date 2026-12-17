import { Badge } from './ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { isSupabaseConfigured } from '../lib/supabase.js';

export default function AccountChip({ onOpenAuth, onOpenPaywall }) {
  const { user, profile, signOut } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <Badge tone="amber" className="whitespace-nowrap">
        نسخة تجريبية مفتوحة (بدون Supabase)
      </Badge>
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={onOpenAuth}
        className="rounded-lg bg-brand px-3 py-1.5 text-[12px] font-bold text-white hover:bg-brand-dark"
      >
        تسجيل الدخول
      </button>
    );
  }

  const subscribed = Boolean(profile.is_subscribed);
  const exhausted = !subscribed && profile.trial_used >= profile.trial_limit;
  // العداد ممكن يبقى معروض محلياً (السيرفر ما رجّعش رقم) أو آخر قيمة معروفة (فشل الطلب).
  // بنقول ده صريح في العنوان عشان مفيش رقم يبان كأنه متخزّن على السيرفر وهو مش كده.
  const optimistic = profile.trial_source === 'missing' || profile.trial_source === 'lower';
  const failed = profile.trial_source === 'error';
  const chipTitle = failed
    ? 'تعذر تحديث العداد من السيرفر — الرقم ده آخر قيمة معروفة. التفاصيل في Console'
    : optimistic
      ? 'العداد معروض محلياً — السيرفر ما أكدّش القيمة الجديدة. التفاصيل في Console'
      : exhausted
        ? 'انتهت التجربة المجانية — اضغط للاشتراك'
        : 'التجربة المجانية';

  return (
    <div className="flex items-center gap-1.5">
      <span className="hidden max-w-[150px] truncate text-[11px] text-ink-soft sm:inline" dir="ltr" title={user.email}>
        {user.email}
      </span>
      {subscribed ? (
        <Badge tone="brand">مشترك</Badge>
      ) : (
        <button type="button" onClick={onOpenPaywall} className="cursor-pointer" title={chipTitle}>
          <Badge tone={exhausted ? 'danger' : optimistic || failed ? 'amber' : 'neutral'}>
            {`تجربة ${profile.trial_used}/${profile.trial_limit}${optimistic ? '*' : ''}${exhausted ? ' · انتهت' : ''}`}
          </Badge>
        </button>
      )}
      <button
        type="button"
        onClick={signOut}
        className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-ink-soft hover:bg-line-soft"
      >
        خروج
      </button>
    </div>
  );
}
