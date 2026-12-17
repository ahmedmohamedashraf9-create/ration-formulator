// تنسيق أرقام: أرقام لاتينية وفاصلة عشرية عادية (اللي المربي متعوّد عليه).
export const nf = (v, digits = 2) =>
  Number.isFinite(Number(v))
    ? Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';

export const n0 = (v) => nf(v, 0);
export const n1 = (v) => nf(v, 1);
export const n2 = (v) => nf(v, 2);
export const n3 = (v) => nf(v, 3);

export const egp = (v, digits = 2) => (Number.isFinite(Number(v)) ? `${nf(v, digits)} ج.م` : '—');

export const todayAr = () =>
  new Date().toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

export const GROUP_LABELS = { خشن: 'خشن (أعلاف مالئة)', مركز: 'مركزات', 'إضافة': 'إضافات ومكملات' };
