import { useState } from 'react';
import { X } from 'lucide-react';
import { PAYMENT, hasPaymentNumber, hasContact } from '../lib/supabase.js';

export default function PaywallModal({ onClose, trialLimit }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT.number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="تفعيل الاشتراك">
      <div className="w-full max-w-md rounded-t-2xl border border-line bg-card p-4 shadow-xl sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[15px] font-bold">انتهت التجربة المجانية</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink-soft hover:bg-line-soft"
          >
            <X size={13} strokeWidth={1.6} aria-hidden="true" />
            إغلاق
          </button>
        </div>

        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-soft">
          استخدمت {trialLimit} حساب مجاني. لتفعيل الاشتراك يتم التحويل عبر {PAYMENT.methods}
          {hasPaymentNumber ? ' على الرقم أدناه، ' : ' '}
          مع إرسال صورة التحويل، ويُفعّل الاشتراك يدوياً من لوحة الإدارة بعد التأكد من التحويل.
        </p>

        {hasPaymentNumber ? (
          <div className="mt-3 rounded-xl border border-line bg-paper px-3 py-2.5">
            <p className="text-[10.5px] font-semibold text-ink-soft">{PAYMENT.methods}</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span dir="ltr" className="tnum text-[17px] font-extrabold tracking-wide">
                {PAYMENT.number}
              </span>
              <button
                type="button"
                onClick={copy}
                className="rounded-lg border border-line bg-card px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
              >
                {copied ? 'تم النسخ' : 'نسخ الرقم'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-amber-line bg-amber-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-ink">
            سيتم توفير رقم الدفع من العيادة / الإدارة. لا يوجد رقم دفع مضبوط في التطبيق حالياً، فتواصل مع الإدارة لتفعيل حسابك.
          </div>
        )}

        {hasContact ? (
          <div className="mt-2 rounded-xl border border-line bg-paper px-3 py-2.5">
            <p className="text-[10.5px] font-semibold text-ink-soft">للتواصل وإرسال الإيصال</p>
            <a
              dir="ltr"
              href={`https://wa.me/${String(PAYMENT.contact).replace(/[^0-9]/g, '')}`}
              target="_blank"
              rel="noreferrer noopener"
              className="tnum mt-1 block text-[15px] font-bold text-brand underline"
            >
              {PAYMENT.contact}
            </a>
          </div>
        ) : null}

        {PAYMENT.price ? <p className="mt-2 text-[12px] font-semibold">سعر الاشتراك: {PAYMENT.price}</p> : null}

        <p className="mt-3 text-[10.5px] leading-relaxed text-ink-soft">
          التفعيل ليس آلياً: يتم من لوحة الإدارة بعد مراجعة التحويل. وإذا كنت قد حوّلت بالفعل، أرسل الإيصال إلى الإدارة وسيُفعّل حسابك.
        </p>
      </div>
    </div>
  );
}
