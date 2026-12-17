import { useMemo, useState } from 'react';
import { FlaskConical, Search, SearchX, X } from 'lucide-react';
import { Badge, Button, EmptyState, Toggle } from './ui.jsx';
import { n2, GROUP_LABELS } from '../lib/format.js';

const GROUPS = ['خشن', 'مركز', 'إضافة'];

const NUTRIENTS = [
  ['dm', 'مادة جافة DM'],
  ['cp', 'بروتين CP'],
  ['tdn', 'طاقة TDN'],
  ['ndf', 'ألياف NDF'],
  ['starch', 'نشا'],
];

function values(ing, lab) {
  const l = lab[ing.id] || null;
  const hasLab = Boolean(l && Object.keys(l).length > 0);
  return {
    hasLab,
    dm: hasLab && l.dm_pct !== undefined ? l.dm_pct : ing.dm_pct,
    cp: hasLab && l.cp_pct !== undefined ? l.cp_pct : ing.cp_pct,
    tdn: hasLab && l.tdn_pct !== undefined ? l.tdn_pct : ing.tdn_pct,
    ndf: hasLab && l.ndf_pct !== undefined ? l.ndf_pct : ing.ndf_pct,
    starch: hasLab && l.starch_pct !== undefined ? l.starch_pct : ing.starch_pct,
  };
}

function NameCell({ ing, hasLab }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-[14.5px] font-bold leading-snug text-ink">{ing.name}</span>
      {ing.confidence === 'منخفضة' ? <Badge tone="warn">قيمة تقديرية</Badge> : null}
      {hasLab ? <Badge tone="brand">محلّل معملياً</Badge> : null}
      {ing.mycotoxin_risk === 'عالي' ? <Badge tone="danger">فطريات عالية</Badge> : null}
    </div>
  );
}

export default function IngredientsPanel({ ingredients, enabled, prices, lab, onToggle, onPrice, onLab, onOpenLab, actions }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim();
    return ingredients.filter((i) => {
      if (group !== 'all' && i.category !== group) return false;
      if (q && !i.name.includes(q)) return false;
      return true;
    });
  }, [ingredients, query, group]);

  const visibleGroups = group === 'all' ? GROUPS : GROUPS.filter((g) => g === group);

  return (
    <div className="pb-1">
      {/* ── شريط البحث والتصفية ── */}
      <div className="flex flex-col gap-2.5 border-b border-line-soft px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[190px] flex-1 sm:max-w-xs">
            <Search
              size={16}
              strokeWidth={1.9}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 start-3 my-auto text-ink-soft"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم الخامة…"
              aria-label="البحث في الخامات"
              className="input h-11 ps-9 pe-9 text-[13.5px]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="مسح البحث"
                className="absolute inset-y-0 end-2 my-auto flex h-7 w-7 items-center justify-center rounded-lg text-ink-soft hover:bg-muted"
              >
                <X size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-ctl border border-line bg-muted p-1" role="tablist" aria-label="تصنيف الخامات">
            <button
              type="button"
              role="tab"
              aria-selected={group === 'all'}
              onClick={() => setGroup('all')}
              className={`min-h-[34px] rounded-[9px] px-3 text-[12.5px] font-bold transition-colors ${
                group === 'all' ? 'bg-surface text-forest shadow-soft' : 'text-ink-soft hover:text-ink'
              }`}
            >
              الكل
            </button>
            {GROUPS.map((g) => {
              const count = ingredients.filter((i) => i.category === g).length;
              const active = group === g;
              return (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setGroup(g)}
                  className={`min-h-[34px] rounded-[9px] px-3 text-[12.5px] font-bold transition-colors ${
                    active ? 'bg-surface text-forest shadow-soft' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {GROUP_LABELS[g] || g}
                  <span className="num ms-1.5 text-[11px] font-semibold opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
      </div>

      {/* ── القائمة ── */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="لا توجد خامة بهذا الاسم"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={X}
              onClick={() => {
                setQuery('');
                setGroup('all');
              }}
              className="mt-1"
            >
              مسح البحث
            </Button>
          }
        >
          جرّب كلمة أقصر، أو اختر «الكل» لعرض كل الخامات في قاعدة البيانات.
        </EmptyState>
      ) : (
        <div className="px-3.5 pt-3 sm:px-4">
          {visibleGroups.map((g) => {
            const list = filtered.filter((i) => i.category === g);
            if (list.length === 0) return null;
            const onCount = list.filter((i) => enabled[i.id] !== false).length;
            return (
              <div key={g} className="mb-4 last:mb-2">
                <div className="mb-2 flex items-center gap-2.5 px-0.5">
                  <h3 className="text-[13.5px] font-bold text-forest">{GROUP_LABELS[g] || g}</h3>
                  <span className="num text-[11.5px] font-semibold text-ink-soft">
                    {onCount} من {list.length} مفعّلة
                  </span>
                  <span className="h-px flex-1 bg-line-soft" aria-hidden="true" />
                </div>

                {/* ── جدول الديسكتوب ── */}
                <div className="hidden overflow-x-auto rounded-card border border-line bg-surface md:block">
                  <table className="w-full border-collapse">
                    <thead className="bg-muted">
                      <tr>
                        <th scope="col" className="w-[30%] px-3 py-2.5 text-start text-[11.5px] font-bold text-ink-soft">
                          الخامة
                        </th>
                        {NUTRIENTS.map(([k, label]) => (
                          <th
                            key={k}
                            scope="col"
                            className="w-[84px] whitespace-nowrap px-2 py-2.5 text-center text-[11.5px] font-bold text-ink-soft"
                          >
                            {label}
                          </th>
                        ))}
                        <th scope="col" className="w-[124px] whitespace-nowrap px-2 py-2.5 text-center text-[11.5px] font-bold text-ink-soft">
                          السعر ج.م/كجم
                        </th>
                        <th scope="col" className="w-[104px] px-2 py-2.5 text-center text-[11.5px] font-bold text-ink-soft">
                          تحليل
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((ing) => {
                        const isOn = enabled[ing.id] !== false;
                        const v = values(ing, lab);
                        return (
                          <tr
                            key={ing.id}
                            className={`border-t border-line-soft transition-colors ${isOn ? 'hover:bg-muted/60' : 'bg-muted/40'}`}
                          >
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <Toggle checked={isOn} onChange={(next) => onToggle(ing.id, next)} label={`تفعيل ${ing.name}`} />
                                <div className={`min-w-0 ${isOn ? '' : 'opacity-70'}`}>
                                  <NameCell ing={ing} hasLab={v.hasLab} />
                                </div>
                              </div>
                            </td>
                            {NUTRIENTS.map(([k]) => (
                              <td key={k} className="num px-2 py-2.5 text-center text-[13px] font-medium text-ink">
                                {n2(v[k])}
                              </td>
                            ))}
                            <td className="px-2 py-2.5">
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={prices[ing.id] ?? ''}
                                onChange={(e) => onPrice(ing.id, e.target.value)}
                                placeholder="—"
                                aria-label={`سعر ${ing.name} ج.م لكل كجم طازج`}
                                className="input num mx-auto h-10 w-[96px] text-center text-[13px] font-semibold"
                              />
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <Button
                                variant={v.hasLab ? 'soft' : 'secondary'}
                                size="sm"
                                icon={FlaskConical}
                                onClick={() => onOpenLab(ing)}
                                aria-label={v.hasLab ? `تعديل تحليل معمل ${ing.name}` : `إدخال تحليل معمل ${ing.name}`}
                              >
                                {v.hasLab ? 'محلّل' : 'تحليل'}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* ── بطاقات الموبايل ── */}
                <ul className="divide-y divide-line-soft overflow-hidden rounded-card border border-line bg-surface md:hidden">
                  {list.map((ing) => {
                    const isOn = enabled[ing.id] !== false;
                    const v = values(ing, lab);
                    return (
                      <li key={ing.id} className={`px-3.5 py-3 ${isOn ? '' : 'bg-muted/40'}`}>
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">
                            <Toggle checked={isOn} onChange={(next) => onToggle(ing.id, next)} label={`تفعيل ${ing.name}`} />
                          </div>
                          <div className={`min-w-0 flex-1 ${isOn ? '' : 'opacity-75'}`}>
                            <NameCell ing={ing} hasLab={v.hasLab} />
                            <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1.5">
                              {NUTRIENTS.map(([k, label]) => (
                                <div key={k} className="min-w-0">
                                  <dt className="truncate text-[10.5px] font-medium text-ink-soft">{label}</dt>
                                  <dd className="num text-[13px] font-semibold text-ink">{n2(v[k])}%</dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        </div>
                        <div className="mt-2.5 flex items-end gap-2 ps-[52px]">
                          <label className="block flex-1">
                            <span className="mb-1 block text-[10.5px] font-medium text-ink-soft">سعر الكيلو الطازج (ج.م/كجم)</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              value={prices[ing.id] ?? ''}
                              onChange={(e) => onPrice(ing.id, e.target.value)}
                              placeholder="—"
                              aria-label={`سعر ${ing.name} ج.م لكل كجم طازج`}
                              className="input num h-11 text-[13.5px] font-semibold"
                            />
                          </label>
                          <Button
                            variant={v.hasLab ? 'soft' : 'secondary'}
                            size="md"
                            icon={FlaskConical}
                            onClick={() => onOpenLab(ing)}
                            aria-label={v.hasLab ? `تعديل تحليل معمل ${ing.name}` : `إدخال تحليل معمل ${ing.name}`}
                            className="shrink-0"
                          >
                            {v.hasLab ? 'محلّل' : 'تحليل'}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          <p className="px-0.5 pb-3 pt-1 text-[11.5px] leading-relaxed text-ink-soft">
            الخامات غير المفعّلة تُستبعد من الحل تماماً. الأسعار التي تدخلها محفوظة في المتصفح على جهازك. القيم الغذائية على أساس المادة
            الجافة.
          </p>
        </div>
      )}
    </div>
  );
}
