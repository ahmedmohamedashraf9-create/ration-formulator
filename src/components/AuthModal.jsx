import { useEffect, useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import { Button, Notice } from './ui.jsx';
import { useAuth, probeGoogleProvider, GOOGLE_DISABLED_MESSAGE } from '../lib/auth.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function AuthModal({ onClose, initialMode = 'signin', reason }) {
  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  // 'checking' | 'on' | 'off' | 'unknown' — حالة مزوّد Google من إعدادات المشروع
  const [google, setGoogleState] = useState('checking');

  useEffect(() => {
    let alive = true;
    probeGoogleProvider().then((v) => {
      if (!alive) return;
      setGoogleState(v === true ? 'on' : v === false ? 'off' : 'unknown');
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // التحقق هنا بالعربي بدل رسائل المتصفح الإنجليزية (الفورم عليه noValidate)
  const validate = () => {
    const mail = email.trim();
    if (!mail) return 'اكتب البريد الإلكتروني أولاً.';
    if (!EMAIL_RE.test(mail)) return 'صيغة البريد الإلكتروني غير صحيحة — اكتبها بالشكل التالي: name@example.com';
    if (!password) return 'اكتب كلمة المرور.';
    if (password.length < 6) return 'كلمة المرور قصيرة — 6 أحرف على الأقل.';
    return null;
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    const fn = mode === 'signin' ? signIn : signUp;
    const res = await fn(email.trim(), password);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.needsConfirm) {
      setInfo('تم إنشاء الحساب. افتح الرسالة التي وصلت إلى بريدك وأكّد الحساب، ثم سجّل الدخول.');
      return;
    }
    onClose();
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    const mail = email.trim();
    if (!EMAIL_RE.test(mail)) {
      setError('اكتب بريد حسابك أولاً لإرسال رابط استعادة كلمة المرور إليه.');
      return;
    }
    setBusy(true);
    const res = await resetPassword(mail);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setInfo('أُرسل إليك رابط استعادة كلمة المرور على البريد. افتحه وغيّر كلمة المرور، ثم سجّل الدخول من هنا.');
  };

  const googleSignIn = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    const res = await signInWithGoogle();
    setBusy(false);
    if (res?.error) {
      setError(res.error);
      if (res.disabled) setGoogleState('off');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-forest-deep/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تسجيل الدخول"
    >
      <div className="animate-rise w-full max-w-md rounded-t-card border border-line bg-surface shadow-lift sm:rounded-card">
        <div className="flex items-center gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
          <span className="brand-tile flex h-12 w-12 shrink-0 items-center justify-center rounded-xl p-1 ring-1 ring-line">
            <img src="/logo.png" alt="شعار علفة رابح" width="48" height="48" className="h-full w-full object-contain" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[15px] font-extrabold leading-tight text-forest">
              علفة رابح <span className="font-sans text-gold">|</span> Alfet Rabeh
            </p>
            <p className="mt-0.5 text-[11px] leading-tight text-ink-soft">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ms-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink-soft transition-colors hover:bg-muted"
            aria-label="إغلاق"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5">
          <h3 className="text-[18px] font-bold text-ink">{mode === 'signin' ? 'تسجيل الدخول' : 'حساب جديد'}</h3>
          {reason ? <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{reason}</p> : null}

          {google === 'off' ? (
            <div className="mt-3">
              <Notice tone="warn">{GOOGLE_DISABLED_MESSAGE}</Notice>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={googleSignIn}
                disabled={busy}
                className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-ctl border border-line bg-surface px-4 text-[14px] font-bold text-ink shadow-soft transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
              >
                <GoogleMark />
                المتابعة بحساب Google
              </button>

              <div className="mt-3 flex items-center gap-3">
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                <span className="text-[11.5px] font-semibold text-ink-soft">أو بالبريد الإلكتروني</span>
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
              </div>
            </>
          )}

          <div className="mt-3 flex gap-1 rounded-ctl border border-line bg-muted p-1">
            {[
              ['signin', 'دخول'],
              ['signup', 'حساب جديد'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setError(null);
                  setInfo(null);
                  setShowPassword(false);
                }}
                aria-pressed={mode === key}
                className={`min-h-[38px] flex-1 rounded-[9px] px-3 text-[13px] font-bold transition-colors ${
                  mode === key ? 'bg-surface text-forest shadow-soft' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} noValidate className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-semibold text-ink">البريد الإلكتروني</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                dir="ltr"
                className="input h-11 text-left text-[14px]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-semibold text-ink">كلمة المرور</span>
              <span className="relative block" dir="ltr">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  dir="ltr"
                  className="input h-11 pe-[74px] ps-3 text-left text-[14px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute inset-y-0 end-1.5 my-auto h-8 rounded-lg border border-line bg-surface px-2 text-[11px] font-semibold text-ink-soft transition-colors hover:bg-muted"
                >
                  {showPassword ? 'إخفاء' : 'إظهار'}
                </button>
              </span>
            </label>

            {mode === 'signin' ? (
              <div className="text-start">
                <button
                  type="button"
                  onClick={forgot}
                  disabled={busy}
                  className="text-[12px] font-semibold text-forest underline decoration-agri/40 underline-offset-4 hover:decoration-agri disabled:opacity-60"
                >
                  نسيت كلمة المرور؟
                </button>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-ctl border border-err-line bg-err-soft px-3 py-2 text-[12.5px] leading-relaxed text-err">
                {error}
              </p>
            ) : null}
            {info ? (
              <Notice tone="brand">{info}</Notice>
            ) : null}

            <Button type="submit" disabled={busy} icon={mode === 'signin' ? LogIn : UserPlus} className="w-full" size="lg">
              {busy ? 'جارٍ التنفيذ…' : mode === 'signin' ? 'دخول' : 'إنشاء الحساب'}
            </Button>
          </form>

          <p className="mt-3 text-[11px] leading-relaxed text-ink-soft">
            بياناتك (الأسعار والخامات) محفوظة في متصفحك. يُستخدم الحساب لحساب التجربة المجانية والاشتراك فقط.
          </p>
        </div>
      </div>
    </div>
  );
}

/* علامة Google الرسمية (SVG داخلي، بدون أي أصول خارجية) */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}
