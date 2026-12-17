import { FlaskConical } from 'lucide-react';
import { Badge, Toggle } from './ui.jsx';
import { n2, GROUP_LABELS } from '../lib/format.js';

const GROUPS = ['خشن', 'مركز', 'إضافة'];

export default function IngredientsPanel({ ingredients, enabled, prices, lab, onToggle, onPrice, onLab, onOpenLab }) {
  return (
    <div className="px-3 pb-4 sm:px-4">
      {GROUPS.map((group) => {
        const list = ingredients.filter((i) => i.category === group);
        const onCount = list.filter((i) => enabled[i.id] !== false).length;
        return (
          <div key={group} className="mt-3 first:mt-1">
            <div className="mb-1.5 flex items-center gap-2">
              <h3 className="text-[13px] font-bold text-ink">{GROUP_LABELS[group]}</h3>
              <span className="tnum text-[11px] text-ink-soft">
                {onCount} من {list.length} مفعّلة
              </span>
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-card">
              {list.map((ing, idx) => {
                const isOn = enabled[ing.id] !== false;
                const hasLab = lab[ing.id] && Object.keys(lab[ing.id]).length > 0;
                const dm = hasLab && lab[ing.id].dm_pct !== undefined ? lab[ing.id].dm_pct : ing.dm_pct;
                return (
                  <div
                    key={ing.id}
                    className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2.5 py-2 ${idx > 0 ? 'border-t border-line-soft' : ''} ${
                      isOn ? '' : 'opacity-55'
                    }`}
                  >
                    <Toggle checked={isOn} onChange={(v) => onToggle(ing.id, v)} label={`تفعيل ${ing.name}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-ink">{ing.name}</span>
                        {ing.confidence === 'منخفضة' ? <Badge tone="amber">قيمة تقديرية</Badge> : null}
                        {hasLab ? <Badge tone="brand">محلّل</Badge> : null}
                        {ing.mycotoxin_risk === 'عالي' ? <Badge tone="danger">فطريات عالية</Badge> : null}
                      </div>
                      <p className="tnum mt-0.5 text-[10.5px] text-ink-soft">
                        DM {n2(dm)}% · CP {n2(ing.cp_pct)}% · NDF {n2(ing.ndf_pct)}%
                      </p>
                    </div>
                    <label className="flex items-center gap-1">
                      <span className="sr-only">سعر {ing.name}</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={prices[ing.id] ?? ''}
                        onChange={(e) => onPrice(ing.id, e.target.value)}
                        placeholder="سعر"
                        aria-label={`سعر ${ing.name} ج.م لكل كجم طازج`}
                        className="tnum w-16 rounded-lg border border-line bg-card px-2 py-1 text-center text-[12.5px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                      />
                      <span className="whitespace-nowrap text-[10px] text-ink-soft">ج.م/كجم</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onOpenLab(ing)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        hasLab ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:bg-line-soft'
                      }`}
                    >
                      <FlaskConical size={12} strokeWidth={1.6} aria-hidden="true" />
                      {hasLab ? 'تعديل التحليل' : 'تحليل معمل'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">
        الخامات غير المفعّلة تُستبعد من الحل تماماً. الأسعار التي تدخلها محفوظة في المتصفح.
      </p>
    </div>
  );
}
