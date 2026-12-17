// تنسيق أرقام: أرقام لاتينية وفاصلة عشرية عادية (ما اعتاد عليه المربي).
export const nf = (v, digits = 2) =>
  Number.isFinite(Number(v))
    ? Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';

export const n0 = (v) => nf(v, 0);
export const n1 = (v) => nf(v, 1);
export const n2 = (v) => nf(v, 2);
export const n3 = (v) => nf(v, 3);

// نسبة مئوية كوحدة واحدة داخل نص عربي: العزل الثنائي الاتجاه يبقي علامة % ملتصقة بالرقم
// بدل أن تقفز إلى أول النص (مشكلة شائعة في النص العربي RTL).
export const pct = (v, digits = 1) =>
  Number.isFinite(Number(v)) ? `\u2066${nf(v, digits)}%\u2069` : '—';

export const egp = (v, digits = 2) => (Number.isFinite(Number(v)) ? `${nf(v, digits)} ج.م` : '—');

export const todayAr = () =>
  new Date().toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

export const GROUP_LABELS = { خشن: 'خشن (أعلاف مالئة)', مركز: 'مركزات', 'إضافة': 'إضافات ومكملات' };
