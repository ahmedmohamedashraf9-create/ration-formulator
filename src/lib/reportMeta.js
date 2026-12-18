// بيانات ترويسة التقرير (اختيارية) — محفوظة على الجهاز فقط، لا تُرسل لأي سيرفر.
export const REPORT_META_KEY = 'alfet_rabeh_report_meta';

export const EMPTY_META = { farm: '', vet: '', gov: '' };

export const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'البحيرة', 'المنوفية',
  'الغربية', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء',
  'البحر الأحمر', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
  'الوادي الجديد', 'مطروح',
];

export function loadReportMeta() {
  try {
    const raw = window.localStorage.getItem(REPORT_META_KEY);
    if (!raw) return { ...EMPTY_META };
    const parsed = JSON.parse(raw);
    return {
      farm: typeof parsed?.farm === 'string' ? parsed.farm : '',
      vet: typeof parsed?.vet === 'string' ? parsed.vet : '',
      gov: typeof parsed?.gov === 'string' ? parsed.gov : '',
    };
  } catch {
    return { ...EMPTY_META };
  }
}

export function saveReportMeta(meta) {
  try {
    window.localStorage.setItem(REPORT_META_KEY, JSON.stringify(meta));
  } catch {
    /* التخزين قد يكون ممنوعاً — لا نعطّل الصفحة */
  }
}

export function clearReportMeta() {
  try {
    window.localStorage.removeItem(REPORT_META_KEY);
  } catch {
    /* ignore */
  }
}

/** هل فيه أي بيانات ترويسة فعلاً؟ (الفارغ لا يطبع أي عنوان) */
export function hasReportMeta(meta) {
  return Boolean(meta && (meta.farm.trim() || meta.vet.trim() || meta.gov.trim()));
}
