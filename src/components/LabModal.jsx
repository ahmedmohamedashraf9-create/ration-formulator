import { useEffect, useState } from 'react';

const FIELDS = [
  ['dm_pct', 'المادة الجافة DM %'],
  ['cp_pct', 'البروتين الخام CP %'],
  ['tdn_pct', 'الطاقة TDN %'],
  ['ndf_pct', 'NDF %'],
  ['starch_pct', 'النشا %'],
  ['ee_pct', 'الدهن الخام EE %'],
  ['ca_pct', 'الكالسيوم Ca %'],
  ['p_pct', 'الفوسفور P %'],
];

export default function LabModal({ ingredient, values, onClose, onSave }) {
  const [draft, setDraft] = useState(() => {
    const d = {};
    for (const [k] of FIELDS) d[k] = values?.[k] ?? '';
    return d;
  });

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setField = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const save = () => {
    const out = {};
    for (const [k] of FIELDS) {
      const raw = draft[k];
      if (raw === '' || raw === null || raw === undefined) continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num !== Number(ingredient[k])) out[k] = num;
    }
    onSave(out);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`تحليل معمل — ${ingredient.name}`}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-4 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold">تحليل معمل — {ingredient.name}</h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">
              اترك الخانة فاضية لاستخدام القيمة المرجعية. اللي تكتبه هنا يحل محل المرجعي في الحساب (قاعدة DM الفعلي).
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-soft hover:bg-line-soft" aria-label="إغلاق">
            إغلاق
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">
                {label} <span className="tnum font-normal">(المرجعي {ingredient[k]})</span>
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={draft[k]}
                onChange={(e) => setField(k, e.target.value)}
                placeholder={String(ingredient[k])}
                className="tnum w-full rounded-lg border border-line bg-card px-2.5 py-2 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </label>
          ))}
        </div>

        <p className="mt-3 rounded-lg bg-line-soft px-3 py-2 text-[11px] leading-relaxed text-ink-soft">
          القيم الغذائية كلها على أساس المادة الجافة. لو التحليل بيقول نسبة على الطازج، حوّلها: القيمة ÷ (DM% ÷ 100).
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDraft(Object.fromEntries(FIELDS.map(([k]) => [k, ''])))}
            className="rounded-lg border border-line px-3 py-2 text-[12.5px] font-semibold text-ink-soft hover:bg-line-soft"
          >
            مسح التحليل (استخدام المرجعي)
          </button>
          <button type="button" onClick={save} className="rounded-lg bg-brand px-4 py-2 text-[12.5px] font-bold text-white hover:bg-brand-dark">
            حفظ التحليل
          </button>
        </div>
      </div>
    </div>
  );
}
