import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth.jsx';

export default function AuthModal({ onClose, initialMode = 'signin', reason }) {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const fn = mode === 'signin' ? signIn : signUp;
    const res = await fn(email.trim(), password);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.needsConfirm) {
      setInfo('تم إنشاء الحساب. افتح الرسالة اللي وصلت على الإيميل وأكّد الحساب، وبعدها سجّل الدخول.');
      return;
    }
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="تسجيل الدخول">
      <div className="w-full max-w-md rounded-t-2xl border border-line bg-card p-4 shadow-xl sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold">{mode === 'signin' ? 'تسجيل الدخول' : 'حساب جديد'}</h3>
            {reason ? <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">{reason}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-soft hover:bg-line-soft">
            إغلاق
          </button>
        </div>

        <div className="mt-3 flex gap-1 rounded-xl border border-line bg-[#faf9f5] p-1">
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
              }}
              className={`flex-1 rounded-lg px-3 py-1.5 text-[12.5px] font-bold ${mode === key ? 'bg-brand text-white' : 'text-ink-soft'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">الإيميل</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              dir="ltr"
              className="w-full rounded-xl border border-line bg-card px-3 py-2 text-left text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">الباسورد</span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6 حروف على الأقل"
              dir="ltr"
              className="w-full rounded-xl border border-line bg-card px-3 py-2 text-left text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>

          {error ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-[12px] text-danger">{error}</p> : null}
          {info ? <p className="rounded-lg bg-brand-soft px-3 py-2 text-[12px] text-brand-dark">{info}</p> : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-brand px-4 py-2.5 text-[13px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy ? 'لحظة…' : mode === 'signin' ? 'دخول' : 'إنشاء الحساب'}
          </button>
        </form>

        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-soft">
          بياناتك (الأسعار والخامات) محفوظة في متصفحك. الحساب بيستخدم لحساب التجربة المجانية والاشتراك بس.
        </p>
      </div>
    </div>
  );
}
