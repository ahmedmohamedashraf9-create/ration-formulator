import {
  Award,
  Beef,
  Check,
  Droplets,
  Hourglass,
  Leaf,
  Milk,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { Badge } from './ui.jsx';
import { n1 } from '../lib/format.js';

const CONF_TONE = { عالية: 'brand', متوسطة: 'neutral', منخفضة: 'warn' };

// أيقونة لكل فئة مشتقة من اسمها كما هو في requirements.json (بدون تغيير أي اسم أو قيمة)
function categoryIcon(name = '') {
  if (name.includes('جاموس') && name.includes('حلاب')) return Droplets;
  if (name.includes('حلاب')) return Milk;
  if (name.includes('جاف')) return Leaf;
  if (name.includes('انتظار')) return Hourglass;
  if (name.includes('عجلات')) return Sprout;
  if (name.includes('تشطيب')) return Award;
  if (name.includes('نمو')) return TrendingUp;
  return Beef;
}

function RequirementItem({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] font-medium text-ink-soft">{label}</dt>
      <dd className="num mt-0.5 truncate text-[13px] font-semibold text-ink" dir="ltr">
        {value}
      </dd>
    </div>
  );
}

export default function CategoryPicker({ requirements, value, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
      {requirements.map((r) => {
        const active = r.category === value;
        const Icon = categoryIcon(r.category);
        return (
          <button
            key={r.category}
            type="button"
            onClick={() => onChange(r.category)}
            aria-pressed={active}
            className={`group relative flex flex-col gap-3 rounded-card border p-3.5 text-start transition-all duration-200 ${
              active
                ? 'border-agri bg-agri-soft shadow-soft ring-1 ring-inset ring-agri'
                : 'border-line bg-surface hover:-translate-y-0.5 hover:border-agri/45 hover:shadow-soft'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                  active ? 'bg-forest text-white' : 'bg-muted text-forest group-hover:bg-agri-soft'
                }`}
              >
                <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <span className={`block text-[15.5px] font-bold leading-snug ${active ? 'text-forest' : 'text-ink'}`}>
                  {r.category}
                </span>
                <span className="mt-0.5 block text-[11.5px] font-medium text-ink-soft">
                  مادة جافة مأكولة {r.dmi_kg_day} كجم/يوم
                </span>
              </div>
              {active ? (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest text-white">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </span>
              ) : (
                <Badge tone={CONF_TONE[r.confidence] || 'neutral'}>{r.confidence}</Badge>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-ctl bg-surface/70 px-2.5 py-2 ring-1 ring-inset ring-line/70">
              <RequirementItem label="بروتين CP" value={`${n1(r.cp_min_pct)}–${n1(r.cp_max_pct)}%`} />
              <RequirementItem label="طاقة TDN" value={`≥ ${n1(r.tdn_min_pct)}%`} />
              <RequirementItem label="ألياف NDF" value={`${n1(r.ndf_min_pct)}–${n1(r.ndf_max_pct)}%`} />
              <RequirementItem label="نشا" value={`${n1(r.starch_min_pct ?? 0)}–${n1(r.starch_max_pct)}%`} />
            </dl>
          </button>
        );
      })}
    </div>
  );
}
