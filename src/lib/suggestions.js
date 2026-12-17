/**
 * خامات مقترحة لزيادة التحويل والتوفير
 * ====================================
 * بتظهر في شاشة النتيجة بس، ولما تكون الخامة مش مفعّلة أو مالهاش سعر.
 * الهدف: تنبيه المربي لخامات متاحة في السوق وممكن تقلل التكلفة، بدل ما يفضل
 * على نفس الخامات القديمة.
 */

// الدهن المحمي بيتقترح للحلاب العالي بس
export const HIGH_YIELD_CATEGORIES = Object.freeze(['حلاب 15 لتر', 'حلاب 25 لتر', 'حلاب 35 لتر', 'جاموس حلاب']);

const CANDIDATES = Object.freeze([
  { name: 'مولاس قصب', benefit: 'طاقة رخيصة وسكر بيزوّد الاستساغة ويقلل الغبار — في حدود 5–7% من المادة الجافة.' },
  { name: 'DDGS ذرة', benefit: 'بروتين وطاقة مع بعض بسعر أقل من كسب الصويا.' },
  { name: 'جلوتوفيد', benefit: 'بروتين 21% وطاقة 76% — بديل متوسط السعر لكسب الصويا.' },
  { name: 'تفل بنجر مجفف', benefit: 'ألياف سهلة الهضم وسكر — بيرفع الاستساغة ويقلل تكلفة الطاقة.' },
  { name: 'شعير مجروش', benefit: 'طاقة أرخص من الذرة مع ألياف أكتر — مفيد في التسمين.' },
  { name: 'دهن محمي', benefit: 'طاقة مركزة للحلاب العالي (25–35 لتر) من غير زيادة نشا.', highYieldersOnly: true },
]);

/**
 * @param {object} args
 * @param {Array}  args.ingredients  ingredients.json
 * @param {object} [args.enabled]    { [id]: boolean } من الواجهة
 * @param {object} [args.prices]     أسعار المربي { [id]: number }
 * @param {string} args.category     فئة الحيوان
 * @param {number} [args.limit]      أقصى عدد اقتراحات (افتراضي 3)
 */
export function suggestIngredients({ ingredients, enabled, prices, category, limit = 3 }) {
  const out = [];
  const highYielder = HIGH_YIELD_CATEGORIES.includes(category);

  for (const c of CANDIDATES) {
    if (out.length >= limit) break;
    if (c.highYieldersOnly && !highYielder) continue;
    const ing = ingredients.find((i) => i.name === c.name);
    if (!ing) continue;

    const isEnabled = !enabled || enabled[ing.id] !== false;
    const raw = prices ? prices[ing.id] : undefined;
    const hasPrice = raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0;
    if (isEnabled && hasPrice) continue;

    out.push({
      id: ing.id,
      name: ing.name,
      benefit: c.benefit,
      reason: !isEnabled ? 'not_enabled' : 'no_price',
    });
  }

  return out;
}

export default suggestIngredients;
