import { useEffect, useState } from 'react';
import { Eraser, FlaskConical, Save, X } from 'lucide-react';
import { Button, Notice } from './ui.jsx';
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
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-forest-deep/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`تحليل معمل — ${ingredient.name}`}
    >
      <div className="animate-rise max-h-[92vh] w-full overflow-y-auto rounded-t-card border border-line bg-surface shadow-lift sm:max-w-2xl sm:rounded-card">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line-soft bg-surface/95 px-4 py-3.5 backdrop-blur sm:px-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-agri-soft text-forest ring-1 ring-inset ring-agri-line">
              <FlaskConical size={17} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[16px] font-bold text-ink">تحليل معمل — {ingredient.name}</h3>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink-soft">
                اترك الخانة فارغة لاستخدام القيمة المرجعية. ما تكتبه هنا يحل محل المرجعي في الحساب (قاعدة المادة الجافة الفعلية).
              </p>
            </div>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FIELDS.map(([k, label]) => (
              <label key={k} className="block">
                <span className="mb-1 flex items-baseline justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-ink">{label}</span>
                  <span className="num text-[11px] font-normal text-ink-soft" dir="ltr">
                    المرجعي {ingredient[k]} · {rangeHint(k)}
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
                  className="input num h-11 text-[14px] font-semibold"
                />
              </label>
            ))}
          </div>

          {errors.length > 0 ? (
            <div role="alert" className="mt-3">
              <Notice tone="danger" title="هذه القيم غير منطقية ولن تُحفظ">
                <ul className="list-disc ps-4">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Notice>
            </div>
          ) : null}

          <p className="mt-3 rounded-ctl bg-muted px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-soft">
            القيم الغذائية كلها على أساس المادة الجافة. وإذا كان التحليل يعطي نسبة على الطازج فحوّلها: القيمة ÷ (DM% ÷ 100). المادة
            الجافة يجب أن تكون أكبر من 0 وأقل من أو تساوي 100، وباقي العناصر غير سالبة (TDN يمكن أن يزيد عن 100 لأنه مكافئ طاقة). الحدود
            بجانب كل خانة هي <strong>حدود إدخال تقنية</strong> للتحقق من منطق الأرقام، وليست توصيات تغذية.
          </p>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft bg-surface/95 px-4 py-3 backdrop-blur sm:px-5">
          <Button variant="secondary" icon={Eraser} onClick={clearNow}>
            مسح التحليل (استخدام المرجعي) — يُطبّق فوراً
          </Button>
          <Button icon={Save} onClick={save}>
            حفظ التحليل
          </Button>
        </div>
      </div>
    </div>
  );
}
