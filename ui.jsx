// عناصر واجهة صغيرة مشتركة.
export function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return (
    <Tag className={`card rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(35,41,31,0.05)] ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function SectionHeading({ step, title, hint, aside }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-4 py-3 sm:px-5">
      <div className="flex items-start gap-3">
        {step ? (
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
            {step}
          </span>
        ) : null}
        <div>
          <h2 className="text-[15px] font-bold text-ink">{title}</h2>
          {hint ? <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{hint}</p> : null}
        </div>
      </div>
      {aside}
    </div>
  );
}

const TONES = {
  neutral: 'bg-line-soft text-ink-soft border-line',
  brand: 'bg-brand-soft text-brand border-brand-soft',
  amber: 'bg-amber-soft text-amber-ink border-amber-line',
  danger: 'bg-danger-soft text-danger border-danger-line',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[tone] || TONES.neutral} ${className}`}>
      {children}
    </span>
  );
}

export function Toggle({ checked, onChange, label, id }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
        checked ? 'border-brand bg-brand' : 'border-line bg-[#dcd8cc]'
      }`}
    >
      <span
        className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all ${checked ? 'right-0.5' : 'right-[18px]'}`}
      />
    </button>
  );
}

export function Notice({ tone = 'amber', title, children, className = '' }) {
  const map = {
    amber: 'border-amber-line bg-amber-soft text-amber-ink',
    brand: 'border-brand-soft bg-brand-soft text-brand-dark',
    danger: 'border-danger-line bg-danger-soft text-danger',
  };
  return (
    <div className={`rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed ${map[tone]} ${className}`}>
      {title ? <p className="mb-1 font-bold">{title}</p> : null}
      {children}
    </div>
  );
}

export function Stat({ label, value, unit, hint, tone = 'default' }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3.5">
      <p className="text-[11.5px] font-semibold text-ink-soft">{label}</p>
      <p className={`mt-1 tnum text-2xl font-extrabold leading-tight ${tone === 'brand' ? 'text-brand' : 'text-ink'}`}>
        {value}
        {unit ? <span className="ms-1 text-[13px] font-bold text-ink-soft">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function Th({ children, className = '' }) {
  return <th className={`whitespace-nowrap px-2.5 py-2 text-right text-[11.5px] font-bold text-ink-soft ${className}`}>{children}</th>;
}

export function Td({ children, className = '', ...rest }) {
  return <td className={`px-2.5 py-2 text-[12.5px] ${className}`} {...rest}>{children}</td>;
}
