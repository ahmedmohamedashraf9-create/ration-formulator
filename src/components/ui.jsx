// عناصر واجهة مشتركة — نظام تصميم «علفة رابح»
// كل لون له معنى واحد: أخضر = هوية وفعل أساسي، ذهبي = لمسة، أزرق = بيانات تقنية،
// أحمر = خطأ فقط. لا زخرفة بلون بلا وظيفة.
import { Check, CircleAlert, Info, TriangleAlert } from 'lucide-react';

/* ── الكروت ───────────────────────────────────────────────────────────── */
export function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return (
    <Tag className={`rounded-card border border-line bg-surface shadow-soft ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/* ── ترويسة قسم: رقم الخطوة + أيقونة + عنوان + شرح + شريط جانبي ───────── */
export function SectionHeading({ step, icon: Icon, title, hint, aside, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-line-soft px-4 py-3.5 sm:px-5 sm:py-4 ${className}`}>
      <div className="flex min-w-0 items-start gap-3">
        {step ? (
          <span className="num mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-agri-soft text-[14px] font-bold text-forest ring-1 ring-inset ring-agri-line">
            {step}
          </span>
        ) : Icon ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-agri-soft text-forest ring-1 ring-inset ring-agri-line">
            <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-[18px] font-bold leading-snug text-ink sm:text-[19px]">{title}</h2>
          {hint ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-soft">{hint}</p> : null}
        </div>
      </div>
      {aside ? <div className="flex shrink-0 flex-wrap items-center gap-2">{aside}</div> : null}
    </div>
  );
}

/* ── الشارات ──────────────────────────────────────────────────────────── */
const BADGE_TONES = {
  neutral: 'border-line bg-muted text-ink-soft',
  brand: 'border-agri-line bg-agri-soft text-forest',
  gold: 'border-gold-line bg-gold-soft text-gold-deep',
  sci: 'border-sci-line bg-sci-soft text-sci',
  warn: 'border-warn-line bg-warn-soft text-warn-ink',
  danger: 'border-err-line bg-err-soft text-err',
};

export function Badge({ tone = 'neutral', children, className = '', icon: Icon }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-[3px] text-[11.5px] font-semibold leading-tight ${
        BADGE_TONES[tone] || BADGE_TONES.neutral
      } ${className}`}
    >
      {Icon ? <Icon size={12} strokeWidth={2} aria-hidden="true" className="shrink-0" /> : null}
      {children}
    </span>
  );
}

/* ── مفتاح تشغيل/إيقاف ───────────────────────────────────────────────── */
export function Toggle({ checked, onChange, label, id, disabled = false }) {
  return (
    <button
      type="button"
      id={id}
      dir="ltr"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agri ${
        checked ? 'border-agri bg-agri' : 'border-line bg-[#dbe2da] hover:bg-[#cfd8cf]'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <span
        className={`absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow-sm transition-all duration-200 ${
          checked ? 'left-[23px]' : 'left-[3px]'
        }`}
      />
    </button>
  );
}

/* ── تنبيهات ──────────────────────────────────────────────────────────── */
const NOTICE_TONES = {
  brand: {
    wrap: 'border-agri-line bg-agri-soft text-forest',
    title: 'text-forest',
    icon: Info,
  },
  warn: {
    wrap: 'border-warn-line bg-warn-soft text-warn-ink',
    title: 'text-warn-ink',
    icon: TriangleAlert,
  },
  danger: {
    wrap: 'border-err-line bg-err-soft text-err',
    title: 'text-err',
    icon: CircleAlert,
  },
  sci: {
    wrap: 'border-sci-line bg-sci-soft text-sci',
    title: 'text-sci',
    icon: Info,
  },
  neutral: {
    wrap: 'border-line bg-muted text-ink-soft',
    title: 'text-ink',
    icon: Info,
  },
};

export function Notice({ tone = 'warn', title, children, className = '', icon }) {
  const t = NOTICE_TONES[tone] || NOTICE_TONES.warn;
  const Icon = icon || t.icon;
  return (
    <div className={`flex items-start gap-2.5 rounded-ctl border px-3.5 py-3 text-[13px] leading-relaxed ${t.wrap} ${className}`}>
      <Icon size={16} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-90" />
      <div className="min-w-0">
        {title ? <p className={`mb-0.5 text-[13.5px] font-bold ${t.title}`}>{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

/* ── بطاقة رقم ────────────────────────────────────────────────────────── */
export function Stat({ label, value, unit, hint, tone = 'default', icon: Icon, className = '' }) {
  const primary = tone === 'primary';
  const styles = primary
    ? 'border-forest bg-forest shadow-card'
    : tone === 'brand'
      ? 'border-agri-line bg-agri-soft'
      : tone === 'gold'
        ? 'border-gold-line bg-gold-soft'
        : 'border-line bg-surface';
  const valueColor = primary ? 'text-white' : tone === 'brand' ? 'text-forest' : tone === 'gold' ? 'text-gold-deep' : 'text-ink';
  const labelColor = primary ? 'text-white/80' : 'text-ink-soft';
  const hintColor = primary ? 'text-white/75' : 'text-ink-soft';
  return (
    <div className={`rounded-card border px-4 py-3.5 ${primary ? 'stat-primary' : ''} ${styles} ${className}`}>
      <div className="flex items-center gap-1.5">
        {Icon ? <Icon size={14} strokeWidth={1.8} aria-hidden="true" className={primary ? 'text-white/70' : 'text-ink-soft'} /> : null}
        <p className={`text-[12.5px] font-semibold ${labelColor}`}>{label}</p>
      </div>
      <p className={`num mt-1.5 text-[26px] font-bold leading-none tracking-tight sm:text-[28px] ${valueColor}`}>
        {value}
        {unit ? <span className={`ms-1.5 align-baseline text-[13px] font-semibold ${primary ? 'text-white/70' : 'text-ink-soft'}`}>{unit}</span> : null}
      </p>
      {hint ? <p className={`mt-2 text-[12px] leading-relaxed ${hintColor}`}>{hint}</p> : null}
    </div>
  );
}

/* ── الأزرار ──────────────────────────────────────────────────────────── */
const BTN_VARIANTS = {
  primary:
    'bg-forest text-white border-forest hover:bg-forest-deep active:bg-forest-deep shadow-soft disabled:bg-forest/50 disabled:border-transparent',
  secondary: 'bg-surface text-ink border-line hover:bg-muted hover:border-[#cfd8cf]',
  soft: 'bg-agri-soft text-forest border-agri-line hover:bg-[#dcebe0]',
  gold: 'bg-gold-soft text-gold-deep border-gold-line hover:bg-[#f7ecd5]',
  ghost: 'bg-transparent text-ink-soft border-transparent hover:bg-muted hover:text-ink',
  danger: 'bg-err-soft text-err border-err-line hover:bg-[#f7e2e2]',
};

const BTN_SIZES = {
  sm: 'min-h-[36px] px-3 text-[12.5px] gap-1.5 rounded-[10px]',
  md: 'min-h-[44px] px-4 text-[13.5px] gap-2 rounded-ctl',
  lg: 'min-h-[48px] px-5 text-[14.5px] gap-2 rounded-ctl',
};

export function Button({ variant = 'primary', size = 'md', icon: Icon, iconEnd: IconEnd, children, className = '', ...rest }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center border font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
        BTN_VARIANTS[variant] || BTN_VARIANTS.secondary
      } ${BTN_SIZES[size] || BTN_SIZES.md} ${className}`}
      {...rest}
    >
      {Icon ? <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.9} aria-hidden="true" className="shrink-0" /> : null}
      {children}
      {IconEnd ? <IconEnd size={size === 'sm' ? 14 : 16} strokeWidth={1.9} aria-hidden="true" className="shrink-0" /> : null}
    </button>
  );
}

/* ── حقل مع عنوان ووحدة ──────────────────────────────────────────────── */
export function Field({ label, hint, unit, children, htmlFor, className = '' }) {
  return (
    <label className={`block ${className}`} htmlFor={htmlFor}>
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-ink">{label}</span>
        {unit ? <span className="text-[11.5px] font-medium text-ink-soft">{unit}</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] leading-relaxed text-ink-soft">{hint}</span> : null}
    </label>
  );
}

/* ── جدول ─────────────────────────────────────────────────────────────── */
export function Th({ children, className = '' }) {
  return (
    <th
      scope="col"
      className={`whitespace-nowrap px-3 py-2.5 text-start text-[12px] font-bold uppercase tracking-wide text-ink-soft ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, className = '', ...rest }) {
  return (
    <td className={`px-3 py-3 text-[13.5px] align-middle ${className}`} {...rest}>
      {children}
    </td>
  );
}

/* ── شريط نطاق: يوضح أين وقعت القيمة المحققة داخل المطلوب ─────────────── */
// `ok` يأتي من الحكم المحسوب في الشاشة نفسها، فلا يختلف اللون عن كلمة «داخل الحد».
export function RangeMeter({ min, max, actual, ok = true, label }) {
  const a = Number(actual);
  const hasMin = Number.isFinite(Number(min));
  const hasMax = Number.isFinite(Number(max));
  const mn = hasMin ? Number(min) : null;
  const mx = hasMax ? Number(max) : null;

  let lo;
  let hi;
  if (hasMin && hasMax) {
    const span = Math.max(mx - mn, 0.5);
    const pad = Math.max(0.5, span * 0.9);
    lo = mn - pad;
    hi = mx + pad;
  } else if (hasMin) {
    lo = mn - Math.max(2, Math.abs(mn) * 0.1);
    hi = Math.max(mn * 1.18, a + Math.max(2, Math.abs(a) * 0.05));
  } else if (hasMax) {
    lo = Math.min(0, mx * 0.1);
    hi = mx * 1.35;
  } else {
    return null;
  }
  if (!(hi > lo)) return null;

  const pos = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const bandStart = hasMin ? pos(mn) : 0;
  const bandEnd = hasMax ? pos(mx) : 100;
  const marker = Number.isFinite(a) ? pos(a) : 0;
  const inside = ok;

  return (
    <div
      className="relative h-2.5 w-full min-w-[64px] rounded-full bg-muted ring-1 ring-inset ring-line"
      role="img"
      aria-label={`${label || 'القيمة'}: ${Number.isFinite(a) ? a : '—'} — النطاق المطلوب ${hasMin ? `من ${mn}` : ''} ${
        hasMax ? `إلى ${mx}` : ''
      }`}
    >
      <span
        className={`absolute inset-y-0 rounded-full ${inside ? 'bg-agri/25' : 'bg-err/20'}`}
        style={{ insetInlineStart: `${bandStart}%`, insetInlineEnd: `${100 - bandEnd}%` }}
      />
      <span
        className={`absolute top-1/2 h-3.5 w-[3px] -translate-y-1/2 rounded-full ring-2 ring-white ${
          inside ? 'bg-forest' : 'bg-err'
        }`}
        style={{ insetInlineStart: `calc(${marker}% - 1.5px)` }}
      />
    </div>
  );
}

/* ── شريط توزيع نسبي (تركيب العليقة) ─────────────────────────────────── */
export const SHARE_COLORS = [
  '#153c2b',
  '#28734c',
  '#4c8a63',
  '#7aa889',
  '#d8a64b',
  '#c08a3a',
  '#315e87',
  '#5c86a8',
  '#8a9a8e',
  '#b7c4b8',
];

export function ShareBar({ items }) {
  const total = items.reduce((s, i) => s + (Number(i.value) || 0), 0);
  if (!(total > 0)) return null;
  return (
    <div>
      <div className="flex h-3.5 w-full overflow-hidden rounded-full ring-1 ring-inset ring-line" dir="rtl">
        {items.map((item, idx) => {
          const pct = (Number(item.value) / total) * 100;
          if (pct <= 0) return null;
          return (
            <span
              key={item.key ?? item.name ?? idx}
              className="h-full transition-[width] duration-300"
              style={{ width: `${pct}%`, backgroundColor: item.color || SHARE_COLORS[idx % SHARE_COLORS.length] }}
              title={`${item.name}: ${pct.toFixed(1)}%`}
            />
          );
        })}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
        {items.map((item, idx) => {
          const pct = (Number(item.value) / total) * 100;
          if (pct <= 0) return null;
          return (
            <li key={`legend-${item.key ?? item.name ?? idx}`} className="flex items-center gap-1.5 text-[12px] text-ink-soft">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: item.color || SHARE_COLORS[idx % SHARE_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="font-semibold text-ink">{item.name}</span>
              <span className="num text-ink-soft">{pct.toFixed(1)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ── حالة فارغة ───────────────────────────────────────────────────────── */
export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      {Icon ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-soft">
          <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
        </span>
      ) : null}
      <p className="text-[14px] font-bold text-ink">{title}</p>
      {children ? <p className="max-w-sm text-[12.5px] leading-relaxed text-ink-soft">{children}</p> : null}
      {action}
    </div>
  );
}

/* ── علامة صح صغيرة ──────────────────────────────────────────────────── */
export function CheckMark({ className = '' }) {
  return <Check size={12} strokeWidth={2.6} aria-hidden="true" className={className} />;
}
