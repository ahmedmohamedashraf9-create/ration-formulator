import { LogOut, UserRound } from 'lucide-react';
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
        className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-[12px] font-bold text-[#1e2a22] transition hover:brightness-105"
      >
        <UserRound size={14} strokeWidth={1.6} aria-hidden="true" />
        تسجيل الدخول
      </button>
    );
  }

  const subscribed = Boolean(profile.is_subscribed);
  const exhausted = !subscribed && profile.trial_used >= profile.trial_limit;
  // قد يُعرض العداد محلياً (لم يُرجع السيرفر رقماً) أو آخر قيمة معروفة (فشل الطلب).
  // نوضح ذلك صراحةً في العنوان حتى لا يبدو الرقم مخزّناً على السيرفر وهو ليس كذلك.
  const optimistic = profile.trial_source === 'missing' || profile.trial_source === 'lower';
  const failed = profile.trial_source === 'error';
  const chipTitle = failed
    ? 'تعذر تحديث العداد من السيرفر — هذا الرقم آخر قيمة معروفة. التفاصيل في وحدة التحكم'
    : optimistic
      ? 'العداد معروض محلياً — لم يؤكد السيرفر القيمة الجديدة. التفاصيل في وحدة التحكم'
      : exhausted
        ? 'انتهت التجربة المجانية — اضغط للاشتراك'
        : 'التجربة المجانية';

  return (
    <div className="flex items-center gap-1.5">
      <span className="hidden max-w-[150px] truncate text-[11px] text-white/70 sm:inline" dir="ltr" title={user.email}>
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
        className="inline-flex items-center gap-1 rounded-lg border border-white/25 px-2 py-1 text-[11px] font-semibold text-white/85 hover:bg-white/10"
      >
        <LogOut size={13} strokeWidth={1.6} aria-hidden="true" />
        خروج
      </button>
    </div>
  );
}
