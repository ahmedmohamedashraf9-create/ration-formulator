import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase.js';

const AuthContext = createContext(null);

const EMPTY = { trial_used: 0, trial_limit: 1, is_subscribed: false, trial_source: 'unknown' };

/** الرسالة الموحّدة لما يتعذّر التحقق من الرصيد (fail-closed). */
export const GATE_VERIFY_FAILED = 'تعذّر التحقق من رصيد حسابك حالياً، يرجى المحاولة مجدداً.';

/** رسالة الزرار لما يكون مزوّد Google مش مفعّل في المشروع. */
export const GOOGLE_DISABLED_MESSAGE = 'الدخول بحساب Google غير مفعّل حالياً. استخدم البريد الإلكتروني وكلمة المرور بالأسفل.';

/**
 * فحص مزوّد Google من إعدادات المشروع العامة (/auth/v1/settings) قبل أي تنقّل.
 * `signInWithOAuth` بينقّل الصفحة على طول من غير ما يرجّع خطأ، فلو المزوّد مش مفعّل
 * المستخدم كان بيطلع على صفحة JSON خام من Supabase. الفحص ده بيمنع التنقّل أصلاً.
 * النتيجة: true (مفعّل) · false (مقفول) · null (تعذّر الفحص — نسيبه يجرب زي الأول).
 */
let googleProbe = null;
export function probeGoogleProvider() {
  if (!isSupabaseConfigured) return Promise.resolve(false);
  if (!googleProbe) {
    const base = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    googleProbe = fetch(`${base}/auth/v1/settings`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d && d.external ? Boolean(d.external.google) : null))
      .catch(() => null);
  }
  return googleProbe;
}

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

  /** الدخول بحساب Google (الطريقة الأساسية). بيرجّع error بالعربي لو المزوّد مش مفعّل. */
  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
    // فحص المزوّد قبل أي تنقّل: لو مقفول منعرضش رسالة عربية بدل صفحة JSON بتاعة Supabase
    const enabled = await probeGoogleProvider();
    if (enabled === false) return { error: GOOGLE_DISABLED_MESSAGE, disabled: true };
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
      });
      if (error) return { error: translateAuthError(error.message) };
      return { error: null, redirected: true };
    } catch (err) {
      return { error: translateAuthError(err?.message || err) };
    }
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
   *
   * السياسة: **fail-closed** — مفيش حساب إلا لو السيرفر رجّع `allowed: true` صريحة.
   * أي خطأ شبكة، أو كود خطأ، أو رد غير متوقع، أو إعداد Supabase ناقص = منع الحساب
   * برسالة عربية واضحة (GATE_VERIFY_FAILED). لا يوجد أي مسار بيفتح الحساب ضمنياً.
   */
  const requestCalculation = useCallback(async () => {
    const blocked = (detail) => {
      setProfile((p) => ({ ...p, trial_source: 'error' }));
      return { allowed: false, reason: 'verify_failed', message: GATE_VERIFY_FAILED, detail };
    };

    if (!isSupabaseConfigured) {
      // مفيش سيرفر يتحقق من الرصيد: الحساب موقوف (كان زمان بيفتح للتجربة المحلية).
      console.error('[trial] Supabase غير مضبوط (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) — الحساب موقوف.');
      return blocked('not_configured');
    }
    if (!supabase || !user) {
      return { allowed: false, reason: 'unauthenticated', message: 'سجّل الدخول أولاً لنربط الحساب وتُحسب تجربتك المجانية.' };
    }

    let data;
    try {
      const res = await supabase.rpc('request_calculation');
      if (res.error) {
        console.error('[trial] فشل استدعاء request_calculation — الحساب موقوف:', res.error.message || res.error);
        return blocked(res.error.message || 'rpc_error');
      }
      data = res.data;
    } catch (err) {
      console.error('[trial] خطأ غير متوقع أثناء التحقق من الرصيد — الحساب موقوف:', err);
      return blocked(String(err?.message || err));
    }

    const payload = data && typeof data === 'object' ? data : null;
    if (!payload || payload.allowed !== true) {
      if (payload && payload.allowed === false) {
        const limit = Number.isFinite(Number(payload.trial_limit)) ? Number(payload.trial_limit) : undefined;
        const serverUsed = Number.isFinite(Number(payload.trial_used)) ? Number(payload.trial_used) : null;
        setProfile((p) => ({
          ...p,
          trial_used: serverUsed ?? p.trial_used,
          trial_limit: limit ?? p.trial_limit,
          is_subscribed: payload.subscribed ?? p.is_subscribed,
          trial_source: 'server',
        }));
        return { allowed: false, reason: payload.reason || 'trial_exhausted', ...payload };
      }
      console.error('[trial] رد request_calculation غير متوقع (مفيش allowed: true صريحة) — الحساب موقوف:', payload);
      return blocked('unexpected_payload');
    }

    // العداد في الهيدر لازم يزيد فوراً بعد الحساب الناجح، من غير Refresh.
    // إذا لم يُرجع السيرفر trial_used (أو أرجع رقماً أقل من المتوقع) نزيده محلياً
    // ونطبع خطأ واضحاً في وحدة التحكم لأن هذا يعني أن الدالة السحابية لا تحدّث العداد.
    const limit = Number.isFinite(Number(payload.trial_limit)) ? Number(payload.trial_limit) : undefined;
    const serverUsed = Number.isFinite(Number(payload.trial_used)) ? Number(payload.trial_used) : null;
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
  }, [user]);

  const value = useMemo(
    () => ({ user, profile, ready, signIn, signUp, signInWithGoogle, signOut, resetPassword, requestCalculation, refreshProfile: loadProfile }),
    [user, profile, ready, signIn, signUp, signInWithGoogle, signOut, resetPassword, requestCalculation, loadProfile],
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
  if (m.includes('provider is not enabled') || m.includes('unsupported provider') || m.includes('provider not enabled'))
    return 'الدخول بحساب Google غير مفعّل حالياً. استخدم البريد الإلكتروني وكلمة المرور، أو فعّل مزوّد Google من إعدادات Supabase.';
  if (m.includes('redirect_uri_mismatch') || m.includes('redirect uri'))
    return 'إعداد الدخول بحساب Google ناقص (Redirect URI). استخدم البريد الإلكتروني مؤقتاً أو راجع إعدادات المزوّد في Supabase.';
  return message;
}
