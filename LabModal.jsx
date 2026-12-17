import { useEffect, useState } from 'react';
import { Eraser, FlaskConical, X } from 'lucide-react';
import { LAB_LIMITS, validateLabPatch } from '../engine/solveRation.js';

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

const rangeHint = (key) => {
  const lim = LAB_LIMITS[key];
  if (!lim) return '';
  if (lim.max === null) return `أكبر من ${lim.min}`;
  if (lim.exclusiveMin) return `أكبر من ${lim.min} وأقل من أو تساوي ${lim.max}`;
  return `${lim.min}–${lim.max}`;
};

export default function LabModal({ ingredient, values, onClose, onSave }) {
  const [draft, setDraft] = useState(() => {
    const d = {};
    for (const [k] of FIELDS) d[k] = values?.[k] ?? '';
    return d;
  });
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setField = (k, v) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors([]);
  };

  const save = () => {
    const out = {};
    for (const [k] of FIELDS) {
      const raw = draft[k];
      if (raw === '' || raw === null || raw === undefined) continue;
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        setErrors([`القيمة المدخلة في «${LAB_LIMITS[k]?.label || k}» ليست رقماً.`]);
        return;
      }
      if (num !== Number(ingredient[k])) out[k] = num;
    }
    // التحقق مطابق تماماً لتحقق المحرك، فالرسالة هنا هي نفسها التي تظهر عند الحساب
    const problems = validateLabPatch(out, ingredient.name);
    if (problems.length > 0) {
      setErrors(problems);
      return;
    }
    setErrors([]);
    onSave(out);
  };

  // «مسح التحليل» بيطبق فوراً: بيرجع للقيم المرجعية ويقفل النافذة من غير خطوة حفظ
  const clearNow = () => {
    setDraft(Object.fromEntries(FIELDS.map(([k]) => [k, ''])));
    setErrors([]);
    onSave({});
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`تحليل معمل — ${ingredient.name}`}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-4 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-[15px] font-bold">
              <FlaskConical size={16} strokeWidth={1.6} aria-hidden="true" />
              تحليل معمل — {ingredient.name}
            </h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">
              اترك الخانة فارغة لاستخدام القيمة المرجعية. ما تكتبه هنا يحل محل المرجعي في الحساب (قاعدة المادة الجافة الفعلية).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink-soft hover:bg-line-soft"
            aria-label="إغلاق"
          >
            <X size={13} strokeWidth={1.6} aria-hidden="true" />
            إغلاق
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">
                {label}{' '}
                <span className="tnum font-normal">
                  (المرجعي {ingredient[k]} · حدود الإدخال <span dir="ltr">{rangeHint(k)}</span>)
                </span>
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={draft[k]}
                onChange={(e) => setField(k, e.target.value)}
                placeholder={String(ingredient[k])}
                aria-invalid={errors.length > 0 ? 'true' : undefined}
                className={`tnum w-full rounded-lg border bg-card px-2.5 py-2 text-[13px] outline-none focus:ring-2 focus:ring-brand/15 ${
                  errors.length > 0 ? 'border-danger-line focus:border-danger' : 'border-line focus:border-brand'
                }`}
              />
            </label>
          ))}
        </div>

        {errors.length > 0 ? (
          <div role="alert" className="mt-3 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[11.5px] leading-relaxed text-danger">
            <p className="mb-1 font-bold">هذه القيم غير منطقية ولن تُحفظ:</p>
            <ul className="list-disc ps-4">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-3 rounded-lg bg-line-soft px-3 py-2 text-[11px] leading-relaxed text-ink-soft">
          القيم الغذائية كلها على أساس المادة الجافة. وإذا كان التحليل يعطي نسبة على الطازج فحوّلها: القيمة ÷ (DM% ÷ 100).
          المادة الجافة يجب أن تكون أكبر من 0 وأقل من أو تساوي 100، وباقي العناصر غير سالبة (TDN يمكن أن يزيد عن 100 لأنه مكافئ طاقة).
          الحدود بجانب كل خانة هي <strong>حدود إدخال تقنية</strong> للتحقق من منطق الأرقام، وليست توصيات تغذية.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={clearNow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[12.5px] font-semibold text-ink-soft hover:bg-line-soft"
          >
            <Eraser size={14} strokeWidth={1.6} aria-hidden="true" />
            مسح التحليل (استخدام المرجعي) — يُطبّق فوراً
          </button>
          <button type="button" onClick={save} className="rounded-lg bg-brand px-4 py-2 text-[12.5px] font-bold text-white hover:bg-brand-dark">
            حفظ التحليل
          </button>
        </div>
      </div>
    </div>
  );
}
