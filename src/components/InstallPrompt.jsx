// شريط تثبيت التطبيق (PWA) — هادئ، لا يظهر إذا كان التطبيق مثبتاً أو مُغلقاً
// أندرويد/كروم: زر تثبيت حقيقي عبر beforeinstallprompt
// آيفون سفاري: سطر إرشادي فقط (المتصفح لا يسمح بزر تثبيت برمجي)
import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_KEY = 'alfet.install.dismissed';

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [iosHint, setIosHint] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const standaloneNow = () =>
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;

    setStandalone(standaloneNow());

    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }

    const ua = window.navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|Chrome|Android/i.test(ua);
    setIosHint(isIOS && isSafari);

    const onPrompt = (event) => {
      event.preventDefault();
      setDeferred(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    const onDisplayChange = () => setStandalone(standaloneNow());

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    const mq = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
    mq?.addEventListener?.('change', onDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const close = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* التخزين قد يكون معطّلاً — نُغلق الشريط فقط */
    }
  };

  const install = async () => {
    if (!deferred) return;
    setBusy(true);
    try {
      deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice?.outcome === 'accepted') setInstalled(true);
      else close();
    } catch {
      /* اختفت النافذة أو رفض المتصفح — نُغلق بهدوء */
      close();
    } finally {
      setDeferred(null);
      setBusy(false);
    }
  };

  if (standalone || dismissed || installed) return null;
  if (!deferred && !iosHint) return null;

  return (
    <div className="no-print border-t border-line-soft bg-ivory/60">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-gold-deep ring-1 ring-inset ring-gold-line">
            {deferred ? (
              <Smartphone size={14} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <Share size={14} strokeWidth={1.9} aria-hidden="true" />
            )}
          </span>
          {deferred ? (
            <p className="text-[12.5px] font-semibold leading-relaxed text-ink">
              استخدم «علفة رابح» كتطبيق على جهازك، بملء الشاشة وبدون شريط المتصفح.
            </p>
          ) : (
            <p className="text-[12.5px] font-semibold leading-relaxed text-ink">
              لتثبيت التطبيق على آيفون: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {deferred ? (
            <button
              type="button"
              onClick={install}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-agri-line bg-surface px-3 py-1.5 text-[12.5px] font-bold text-forest transition hover:bg-agri-soft disabled:opacity-60"
            >
              <Download size={14} strokeWidth={2} aria-hidden="true" />
              ثبّت التطبيق على جهازك
            </button>
          ) : null}
          <button
            type="button"
            onClick={close}
            aria-label="إغلاق شريط التثبيت"
            className="rounded-lg p-1.5 text-ink-soft transition hover:bg-surface hover:text-ink"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
