import { Badge } from './ui.jsx';

const CONF_TONE = { عالية: 'brand', متوسطة: 'neutral', منخفضة: 'amber' };

export default function CategoryPicker({ requirements, value, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-2 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
      {requirements.map((r) => {
        const active = r.category === value;
        return (
          <button
            key={r.category}
            type="button"
            onClick={() => onChange(r.category)}
            aria-pressed={active}
            className={`rounded-xl border px-3 py-2.5 text-right transition-colors ${
              active ? 'border-brand bg-brand-soft' : 'border-line bg-card hover:border-brand/40 hover:bg-[#faf9f5]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[13.5px] font-bold ${active ? 'text-brand-dark' : 'text-ink'}`}>{r.category}</span>
              <Badge tone={CONF_TONE[r.confidence] || 'neutral'}>{r.confidence}</Badge>
            </div>
            <p className="mt-1 tnum text-[11px] text-ink-soft">
              مادة جافة مأكولة {r.dmi_kg_day} كجم/يوم · CP {r.cp_min_pct}–{r.cp_max_pct}% · TDN ≥ {r.tdn_min_pct}%
            </p>
          </button>
        );
      })}
    </div>
  );
}
