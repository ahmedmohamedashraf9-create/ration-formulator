/**
 * مقارنة الخلطة الذكية بالخلطة التقليدية
 * ======================================
 * الفكرة: نفس محرك solveRation ونفس احتياجات الفئة ونفس الحدود ونفس الأسعار اللي
 * يكتبها المربي، لكن على مجموعة خامات محدودة كالتي يعدّها بنفسه:
 *   - الخشن الذي فعّله المربي (من ingredients.json، فئة «خشن»).
 *   - ذرة صفراء مجروشة + كسب صويا 44% + ردة قمح.
 *   - الإضافات المعدنية: حجر جيري، ثنائي فوسفات كالسيوم، ملح طعام، بريمكس.
 *
 * الدهن المحمي وبيكربونات الصوديوم غير داخلين في المقارنة: فهما أدوات تحسين في
 * الخلطة الذكية وليسا مكونين في خلطة تقليدية، ودخولهما كان يجعل تكلفة «التقليدية»
 * أعلى من الحقيقة (الدهن أغلى خامة في الملف).
 *
 * تُحوَّل الأسماء إلى id من ingredients.json نفسه — لا توجد خامة مخترعة. وإذا لم يكن
 * الاسم موجوداً في الملف يُتجاهل ويُرجع في missing_names.
 */
import { solveRation, FORAGE_CATEGORY } from './solveRation.js';

export const TRADITIONAL_CONCENTRATE_NAMES = Object.freeze(['ذرة صفراء مجروشة', 'كسب صويا 44%', 'ردة قمح']);

export const TRADITIONAL_MINERAL_NAMES = Object.freeze([
  'حجر جيري',
  'ثنائي فوسفات كالسيوم',
  'ملح طعام',
  'بريمكس أملاح وفيتامينات',
]);

const asKey = (v) => String(v);

/** قائمة أسماء الخامات الداخلة في مقارنة الخلطة التقليدية (للتوضيح في الواجهة). */
export function traditionalNames(ingredients) {
  return ingredients
    .filter((i) => i.category === FORAGE_CATEGORY || TRADITIONAL_CONCENTRATE_NAMES.includes(i.name) || TRADITIONAL_MINERAL_NAMES.includes(i.name))
    .map((i) => i.name);
}

/**
 * ids الخلطة التقليدية: الخشن المفعّل + المركزات الثابتة + الإضافات المعدنية.
 * @param {Array} ingredients  ingredients.json
 * @param {Array} [enabledIngredients]  الخامات المفعّلة في الواجهة (id أو اسم)؛ وإن لم تُمرَّر فالمعنى أن الكل مفعّل
 */
export function traditionalIngredientIds(ingredients, enabledIngredients) {
  const wanted = new Set([...TRADITIONAL_CONCENTRATE_NAMES, ...TRADITIONAL_MINERAL_NAMES]);
  const enabledSet = Array.isArray(enabledIngredients) && enabledIngredients.length > 0 ? new Set(enabledIngredients.map(asKey)) : null;
  const ids = [];
  for (const i of ingredients) {
    if (wanted.has(i.name)) {
      ids.push(i.id);
      continue;
    }
    if (i.category === FORAGE_CATEGORY) {
      if (!enabledSet || enabledSet.has(asKey(i.id)) || enabledSet.has(i.name)) ids.push(i.id);
    }
  }
  return ids;
}

const priceOf = (prices, ing) => {
  if (!prices) return undefined;
  for (const key of [ing.id, String(ing.id), ing.name]) {
    const v = prices[key];
    if (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v))) return Number(v);
  }
  return undefined;
};

/**
 * يشغّل نفس المحرك على مجموعة الخامات التقليدية ويرجع نتيجة المقارنة.
 * @returns {{
 *   status: 'ok'|'infeasible'|'missing_prices'|'no_forage'|'error',
 *   ok: boolean, names: string[], message_ar?: string,
 *   cost_per_day?: number, cost_per_kg_dm?: number, ingredients?: Array
 * }}
 */
export function compareTraditionalMix({
  category,
  prices,
  enabledIngredients,
  lab,
  fixedDoses,
  ingredients,
  requirements,
  bounds,
  engineRules,
}) {
  const ids = traditionalIngredientIds(ingredients, enabledIngredients);
  const picked = ingredients.filter((i) => ids.includes(i.id));
  const names = picked.map((i) => i.name);

  if (!picked.some((i) => i.category === FORAGE_CATEGORY)) {
    return {
      status: 'no_forage',
      ok: false,
      names,
      message_ar: 'لا يوجد خشن مفعّل، والخلطة التقليدية يجب أن تحتوي خَشِناً. فعّل خامة خشن واحدة على الأقل.',
    };
  }

  const missing = picked.filter((i) => priceOf(prices, i) === undefined).map((i) => i.name);
  if (missing.length > 0) {
    return {
      status: 'missing_prices',
      ok: false,
      names,
      missing_prices: missing,
      message_ar: `ناقص سعر: ${missing.join('، ')}. المقارنة بالخلطة التقليدية تحتاج سعر كل خامة من خاماتها.`,
    };
  }

  const res = solveRation({
    category,
    prices,
    enabledIngredients: ids,
    lab,
    fixedDoses,
    ingredients,
    requirements,
    bounds,
    engineRules,
  });

  if (!res || res.ok !== true) {
    return {
      status: res && res.status === 'infeasible' ? 'infeasible' : 'error',
      ok: false,
      names,
      message_ar:
        (res && res.message_ar) ||
        'لم يُرجع المحرك حلاً للخلطة التقليدية بالخامات والأسعار الحالية، فلا يوجد رقم مقارنة.',
      blockers: (res && res.blockers) || [],
    };
  }

  return {
    status: 'ok',
    ok: true,
    names,
    cost_per_day: res.cost_per_day,
    cost_per_kg_dm: res.cost_per_kg_dm,
    ingredients: res.ingredients,
    nutrients: res.nutrients,
  };
}

/** الوفر اليومي (تقليدي − ذكي). موجب = الذكية أرخص. */
export function savingOf(smartCost, baseCost) {
  if (!Number.isFinite(Number(smartCost)) || !Number.isFinite(Number(baseCost))) return null;
  return Number(baseCost) - Number(smartCost);
}

export default compareTraditionalMix;
