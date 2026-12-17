import { useState } from 'react';
import { Copy, CreditCard, MessageCircle, X } from 'lucide-react';
import { Button, Notice } from './ui.jsx';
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
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-forest-deep/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تفعيل الاشتراك"
    >
      <div className="animate-rise w-full max-w-md rounded-t-card border border-line bg-surface shadow-lift sm:rounded-card">
        <div className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold-deep ring-1 ring-inset ring-gold-line">
              <CreditCard size={17} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <h3 className="text-[17px] font-bold text-ink">انتهت التجربة المجانية</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink-soft transition-colors hover:bg-muted"
            aria-label="إغلاق"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5">
          <p className="text-[13px] leading-relaxed text-ink-soft">
            استخدمت {trialLimit} حساب مجاني. لتفعيل الاشتراك يتم التحويل عبر {PAYMENT.methods}
            {hasPaymentNumber ? ' على الرقم أدناه، ' : ' '}
            مع إرسال صورة التحويل، ويُفعّل الاشتراك يدوياً من لوحة الإدارة بعد التأكد من التحويل.
          </p>

          {hasPaymentNumber ? (
            <div className="mt-3 rounded-ctl border border-line bg-muted px-3.5 py-3">
              <p className="text-[11.5px] font-semibold text-ink-soft">{PAYMENT.methods}</p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span dir="ltr" className="num text-[19px] font-bold tracking-wide text-ink">
                  {PAYMENT.number}
                </span>
                <Button variant="secondary" size="sm" icon={Copy} onClick={copy}>
                  {copied ? 'تم النسخ' : 'نسخ الرقم'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <Notice tone="warn">
                سيتم توفير رقم الدفع من العيادة / الإدارة. لا يوجد رقم دفع مضبوط في التطبيق حالياً، فتواصل مع الإدارة لتفعيل حسابك.
              </Notice>
            </div>
          )}

          {hasContact ? (
            <div className="mt-2.5 rounded-ctl border border-line bg-muted px-3.5 py-3">
              <p className="text-[11.5px] font-semibold text-ink-soft">للتواصل وإرسال الإيصال</p>
              <a
                dir="ltr"
                href={`https://wa.me/${String(PAYMENT.contact).replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer noopener"
                className="num mt-1 inline-flex items-center gap-1.5 text-[15px] font-bold text-forest underline decoration-agri/40 underline-offset-4"
              >
                <MessageCircle size={15} strokeWidth={1.9} aria-hidden="true" />
                {PAYMENT.contact}
              </a>
            </div>
          ) : null}

          {PAYMENT.price ? <p className="mt-2.5 text-[12.5px] font-semibold text-ink">سعر الاشتراك: {PAYMENT.price}</p> : null}

          <p className="mt-3 text-[11.5px] leading-relaxed text-ink-soft">
            التفعيل ليس آلياً: يتم من لوحة الإدارة بعد مراجعة التحويل. وإذا كنت قد حوّلت بالفعل، أرسل الإيصال إلى الإدارة وسيُفعّل حسابك.
          </p>
        </div>
      </div>
    </div>
  );
}
