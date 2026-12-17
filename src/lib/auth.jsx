import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase.js';

const AuthContext = createContext(null);

const EMPTY = { trial_used: 0, trial_limit: 1, is_subscribed: false, trial_source: 'unknown' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(EMPTY);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  const loadProfile = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('profiles').select('trial_used, is_subscribed').maybeSingle();
    if (error || !data) return;
    setProfile((prev) => ({
      ...prev,
      trial_used: data.trial_used ?? 0,
      is_subscribed: Boolean(data.is_subscribed),
      trial_source: 'server',
    }));
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(data.session?.user ?? null);
      setReady(true);
      if (data.session?.user) loadProfile();
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) loadProfile();
      else setProfile(EMPTY);
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? translateAuthError(error.message) : null };
  }, []);

  const signUp = useCallback(async (email, password) => {
    if (!supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: translateAuthError(error.message) };
    return { error: null, needsConfirm: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(EMPTY);
  }, []);

  /** يبعت رابط استرجاع الباسورد على الإيميل (Supabase). */
  const resetPassword = useCallback(async (email) => {
    if (!supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
    return { error: error ? translateAuthError(error.message) : null };
  }, []);

  /**
   * يطلب من السيرفر السماح بحسابة واحدة. العدّاد والتجربة يُتحكَّم فيهما من قاعدة البيانات
   * (دالة request_calculation)، لا من المتصفح.
   * لو الطلب فشل (شبكة/إعداد) بنسمح بالمحاولة مع تنبيه — التفاصيل في README.
   */
  const requestCalculation = useCallback(async () => {
    if (!isSupabaseConfigured) return { allowed: true, open: true };
    if (!supabase || !user) return { allowed: false, reason: 'unauthenticated' };
    try {
      const { data, error } = await supabase.rpc('request_calculation');
      if (error) {
        // يُطبع الخطأ في وحدة التحكم صراحةً ليظهر إن كانت دالة السيرفر غير موجودة أو مرفوضة
        console.error('[trial] فشل استدعاء request_calculation — لن يتحدث العداد من السيرفر:', error.message || error);
        // لا يزيد العداد محلياً في هذه الحالة: المعروض هو آخر قيمة معروفة فقط
        setProfile((p) => ({ ...p, trial_source: 'error' }));
        return { allowed: true, degraded: true, message: error.message };
      }
      const payload = data || {};
      const limit = Number.isFinite(Number(payload.trial_limit)) ? Number(payload.trial_limit) : undefined;
      const serverUsed = Number.isFinite(Number(payload.trial_used)) ? Number(payload.trial_used) : null;
      if (payload.allowed === false) {
        setProfile((p) => ({
          ...p,
          trial_used: serverUsed ?? p.trial_used,
          trial_limit: limit ?? p.trial_limit,
          is_subscribed: payload.subscribed ?? p.is_subscribed,
          trial_source: 'server',
        }));
        return { allowed: false, reason: payload.reason || 'trial_exhausted', ...payload };
      }
      // العداد في الهيدر لازم يزيد فوراً بعد الحساب الناجح، من غير Refresh.
      // إذا لم يُرجع السيرفر trial_used (أو أرجع رقماً أقل من المتوقع) نزيده محلياً
      // ونطبع خطأ واضحاً في وحدة التحكم لأن هذا يعني أن الدالة السحابية لا تحدّث العداد.
      setProfile((p) => {
        const prevUsed = Number(p.trial_used) || 0;
        const nextLimit = limit ?? p.trial_limit;
        let nextUsed = Math.max(serverUsed ?? 0, prevUsed + 1);
        if (Number.isFinite(nextLimit) && nextLimit > 0) nextUsed = Math.min(nextUsed, Math.max(nextLimit, serverUsed ?? 0));
        if (serverUsed === null) {
          console.error('[trial] رد request_calculation مافيهوش trial_used — اتعرضت زيادة محلية للعداد. راجع دالة request_calculation في Supabase.', payload);
        } else if (serverUsed < prevUsed + 1) {
          console.error(
            `[trial] عداد التجربة على السيرفر (${serverUsed}) ما زادش بعد الحساب (كان ${prevUsed}). الهيدر اتعرض ${nextUsed}/${nextLimit}. راجع دالة request_calculation وجدول profiles.`,
          );
        }
        const source = serverUsed === null ? 'missing' : serverUsed < prevUsed + 1 ? 'lower' : 'server';
        return { ...p, trial_used: nextUsed, trial_limit: nextLimit, is_subscribed: payload.subscribed ?? p.is_subscribed, trial_source: source };
      });
      return { allowed: true, ...payload };
    } catch (err) {
      console.error('[trial] خطأ غير متوقع أثناء تحديث عداد التجربة:', err);
      setProfile((p) => ({ ...p, trial_source: 'error' }));
      return { allowed: true, degraded: true, message: String(err?.message || err) };
    }
  }, [user]);

  const value = useMemo(
    () => ({ user, profile, ready, signIn, signUp, signOut, resetPassword, requestCalculation, refreshProfile: loadProfile }),
    [user, profile, ready, signIn, signUp, signOut, resetPassword, requestCalculation, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

function translateAuthError(message) {
  const m = String(message || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (m.includes('email not confirmed')) return 'يجب تأكيد البريد الإلكتروني أولاً من الرسالة التي وصلتك.';
  if (m.includes('user already registered')) return 'هذا البريد مسجل بالفعل — جرّب تسجيل الدخول.';
  if (m.includes('password should be at least')) return 'كلمة المرور قصيرة — 6 أحرف على الأقل.';
  if (m.includes('unable to validate email')) return 'صيغة البريد الإلكتروني غير صحيحة.';
  if (m.includes('rate limit') || m.includes('too many')) return 'محاولات كثيرة — انتظر قليلاً ثم حاول مرة أخرى.';
  return message;
}
