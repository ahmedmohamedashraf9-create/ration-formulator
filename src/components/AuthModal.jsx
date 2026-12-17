import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function AuthModal({ onClose, initialMode = 'signin', reason }) {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);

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

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="تسجيل الدخول">
      <div className="w-full max-w-md rounded-t-2xl border border-line bg-card p-4 shadow-xl sm:rounded-2xl sm:p-5">
        <div className="mb-3 flex items-center gap-2.5 border-b border-line-soft pb-3">
          <img src="/logo.png" alt="شعار علفة رابح" width="52" height="52" className="h-[52px] w-[52px] shrink-0 object-contain" />
          <div>
            <p className="text-[14px] font-extrabold leading-tight">
              علفة رابح <span className="text-gold">|</span> Alfet Rabeh
            </p>
            <p className="text-[10.5px] leading-tight text-ink-soft">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold">{mode === 'signin' ? 'تسجيل الدخول' : 'حساب جديد'}</h3>
            {reason ? <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">{reason}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink-soft hover:bg-line-soft"
          >
            <X size={13} strokeWidth={1.6} aria-hidden="true" />
            إغلاق
          </button>
        </div>

        <div className="mt-3 flex gap-1 rounded-xl border border-line bg-paper p-1">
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
              className={`flex-1 rounded-lg px-3 py-1.5 text-[12.5px] font-bold ${mode === key ? 'bg-brand text-white' : 'text-ink-soft'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} noValidate className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">البريد الإلكتروني</span>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              dir="ltr"
              className="w-full rounded-xl border border-line bg-card px-3 py-2 text-left text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">كلمة المرور</span>
            <span className="relative block" dir="ltr">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 أحرف على الأقل"
                dir="ltr"
                className="w-full rounded-xl border border-line bg-card py-2 pe-16 ps-3 text-left text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute inset-y-0 end-1.5 my-auto h-7 rounded-lg border border-line bg-card px-2 text-[11px] font-semibold text-ink-soft hover:bg-line-soft"
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </span>
          </label>

          {mode === 'signin' ? (
            <div className="text-start">
              <button type="button" onClick={forgot} disabled={busy} className="text-[11.5px] font-semibold text-brand underline disabled:opacity-60">
                نسيت كلمة المرور؟
              </button>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[12px] text-danger">
              {error}
            </p>
          ) : null}
          {info ? (
            <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 text-[12px] text-brand-dark">
              {info}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-brand px-4 py-2.5 text-[13px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy ? 'جارٍ التنفيذ…' : mode === 'signin' ? 'دخول' : 'إنشاء الحساب'}
          </button>
        </form>

        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-soft">
          بياناتك (الأسعار والخامات) محفوظة في متصفحك. يُستخدم الحساب لحساب التجربة المجانية والاشتراك فقط.
        </p>
      </div>
    </div>
  );
}
