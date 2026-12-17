/**
 * إضافات رفع التحويل وحماية القطيع
 * =================================
 * إضافات بتتجرع بالجرام للرأس في اليوم، وبتتضاف على التكلفة اليومية في الواجهة فقط.
 * مش بتدخل في معادلة أقل تكلفة (solveRation) ومش قيد على الخلطة — التكلفة بتتحسب
 * بعد الحل: (الجرام ÷ 1000) × سعر الكيلو.
 */

export const ADDITIVES = Object.freeze([
  {
    key: 'yeast',
    name: 'خميرة حية',
    short: 'خميرة حية (Live yeast)',
    benefit: 'تحسين تحويل العلف — للتسمين والحلاب',
    default_grams: 15,
    dose_note: 'الجرعة الاسترشادية 15 جم/رأس/يوم حسب بطاقة المنتج',
  },
  {
    key: 'binder',
    name: 'مادة رابطة للسموم الفطرية',
    short: 'مادة رابطة للسموم الفطرية (Mycotoxin binder)',
    benefit: 'حماية القطيع من السموم الفطرية',
    default_grams: 20,
    dose_note: 'الجرعة الاسترشادية 20 جم/رأس/يوم حسب بطاقة المنتج',
  },
]);

export const BINDER_KEY = 'binder';

// الخامات اللي بتشغّل التوصية التلقائية بالمادة الرابطة
export const BINDER_TRIGGER_NAMES = Object.freeze(['سيلاج ذرة', 'ذرة صفراء مجروشة', 'DDGS ذرة']);

// أقل نسبة من المادة الجافة تعتبر إن الخامة موجودة فعلاً في الخلطة
export const BINDER_TRIGGER_MIN_PCT = 0.05;

export const defaultAdditiveSettings = () =>
  Object.fromEntries(ADDITIVES.map((a) => [a.key, { on: false, grams: a.default_grams, price: '' }]));

const numOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * تكلفة الإضافات المفعّلة.
 * @param {object} settings  { yeast: {on, grams, price}, binder: {on, grams, price} }
 */
export function computeAdditions(settings) {
  const rows = [];
  const missing_prices = [];
  let total = 0;
  let grams_total = 0;

  for (const a of ADDITIVES) {
    const s = (settings && settings[a.key]) || {};
    if (!s.on) continue;
    const grams = numOrNull(s.grams);
    const price = numOrNull(s.price);
    const hasGrams = grams !== null && grams > 0;
    const hasPrice = price !== null && price > 0;
    const cost = hasGrams && hasPrice ? (grams / 1000) * price : null;
    if (cost === null) missing_prices.push(a.name);
    else total += cost;
    if (hasGrams) grams_total += grams;
    rows.push({
      key: a.key,
      name: a.short,
      label: a.name,
      grams: hasGrams ? grams : null,
      price_per_kg: hasPrice ? price : null,
      cost: cost === null ? null : Math.round(cost * 1000) / 1000,
      dose_note: a.dose_note,
    });
  }

  return {
    rows,
    total: Math.round(total * 1000) / 1000,
    grams_total,
    missing_prices,
    has_any: rows.length > 0,
    has_cost: total > 0,
  };
}

/** هل الخلطة فيها ذرة صفراء/سيلاج ذرة/DDGS؟ → توصية تلقائية بالمادة الرابطة. */
export function needsMycotoxinBinder(resultIngredients) {
  if (!Array.isArray(resultIngredients)) return false;
  return resultIngredients.some(
    (l) => BINDER_TRIGGER_NAMES.includes(l.name) && Number(l.pct_dm) > BINDER_TRIGGER_MIN_PCT,
  );
}
