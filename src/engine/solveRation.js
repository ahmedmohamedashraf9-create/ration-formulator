/**
 * محرك تركيب العليقة — المرحلة ١
 * ================================
 * يطبّق engine_rules.json حرفياً على ingredients.json / requirements.json /
 * bounds.json باستخدام javascript-lp-solver.
 *
 * أساس الحساب (مهم قبل أي تعديل):
 *  - قيم الخامات الغذائية (CP, TDN, NDF, النشا, EE, Ca, P) على أساس المادة الجافة DM،
 *    وكل الاحتياجات في requirements.json على نفس الأساس. مثال يثبت ذلك: سيلاج الذرة
 *    DM 32% وNDF 45% وCP 8.5% — هذه أرقام على المادة الجافة لا على الطازج.
 *  - المتغير x_i = نسبة الخامة i من إجمالي المادة الجافة المأكولة، ومجموعها 100%.
 *  - كجم طازج للخامة = (المادة الجافة المأكولة × نسبة الخامة) ÷ DM%  [قاعدة "كمية طازجة"].
 *  - الهدف: أقل تكلفة = مجموع (كجم طازج × السعر)                    [قاعدة "الهدف"].
 *  - عند عدم وجود حل: نضيف متغيرات تساهل لكل قيد ونعرض القيد المكسور ومقداره،
 *    ولا نخفف أي حد تلقائياً.                                        [قاعدة "لا يوجد حل"]
 */
import solver from 'javascript-lp-solver';

// ── ثوابت مستخرجة من البيانات والقواعد ────────────────────────────────────────
export const FORAGE_CATEGORY = 'خشن';                 // الخشن = الفئة "خشن" في ingredients.json
export const COTTON_IDS = Object.freeze([13, 14, 15]); // كسب قطن مقشور، كسب قطن غير مقشور، بذرة قطن كاملة
export const COTTON_MAX_TOTAL_PCT = 15;               // الحد الافتراضي (إن لم تكن الفئة محددة في requirements.json)

/** حد منتجات القطن المجمع لفئة (cotton_max_pct في requirements.json، وإلا 15%). */
export function cottonMaxOf(req) {
  const v = req && req.cotton_max_pct;
  return v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : COTTON_MAX_TOTAL_PCT;
}
export const BICARB_NAME = 'بيكربونات صوديوم';
export const SALT_NAME = 'ملح طعام';
export const PREMIX_NAME = 'بريمكس أملاح وفيتامينات';
export const DEFAULT_FIXED_DOSE_PCT = 0.5;            // جرعة الملح والبريمكس الافتراضية (قابلة للتعديل)
// الحد الأدنى العملي: الخامة التي يضعها المحرك بأقل من 1% من المادة الجافة غير عملية في
// الخلط (وزنها صغير جداً على الميزان اليومي). نحاول رفعها إلى 1% إن لم يغيّر ذلك الحل
// بأكثر من 2% في التكلفة، وإلا نترك الحل كما هو وننبّه المستخدم.
export const PRACTICAL_MIN_PCT = 1.0;
export const PRACTICAL_MAX_COST_INCREASE = 0.02;

// ── حدود المنطق للمدخلات (تحقق قبل الحل) ─────────────────────────────────────
// تحليل المعمل: كل القيم على أساس المادة الجافة. DM يجب أن تكون أكبر من 0 وأقل من
// أو تساوي 100، وباقي العناصر غير سالبة، وما هو أصلاً نسبة مئوية <= 100.
// TDN مكافئ طاقة وقد يزيد عن 100 (الدهن المحمي TDN 160 في بياناتك) فلا يوجد حد أعلى.
export const LAB_LIMITS = Object.freeze({
  dm_pct: { min: 0, max: 100, exclusiveMin: true, label: 'المادة الجافة DM %' },
  cp_pct: { min: 0, max: 100, label: 'البروتين الخام CP %' },
  tdn_pct: { min: 0, max: null, label: 'الطاقة TDN %' },
  ndf_pct: { min: 0, max: 100, label: 'NDF %' },
  starch_pct: { min: 0, max: 100, label: 'النشا %' },
  ee_pct: { min: 0, max: 100, label: 'الدهن الخام EE %' },
  ca_pct: { min: 0, max: 100, label: 'الكالسيوم Ca %' },
  p_pct: { min: 0, max: 100, label: 'الفوسفور P %' },
});

// حد إدخال تقني لجرعة الملح والبريمكس (% من المادة الجافة) — ده تنظيم للمدخلات
// وليس توصية تغذية؛ القيم قابلة للتعديل هنا، والمرجع النهائي بطاقة المنتج والطبيب.
export const DOSE_LIMITS = Object.freeze({
  [SALT_NAME]: { min: 0, max: 2, label: 'ملح طعام' },
  [PREMIX_NAME]: { min: 0, max: 3, label: 'بريمكس أملاح وفيتامينات' },
});

/** يتحقق من قيم تحليل معمل لخامة واحدة ويرجّع رسائل عربية واضحة. */
export function validateLabPatch(patch, ingredientName = 'خامة') {
  const errors = [];
  if (!patch || typeof patch !== 'object') return errors;
  for (const [field, raw] of Object.entries(patch)) {
    const lim = LAB_LIMITS[field];
    if (!lim) continue;
    if (raw === '' || raw === null || raw === undefined) continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      errors.push(`تحليل معمل «${ingredientName}»: قيمة ${lim.label} ليست رقماً.`);
      continue;
    }
    const belowMin = lim.exclusiveMin ? value <= lim.min : value < lim.min;
    const aboveMax = lim.max !== null && value > lim.max;
    if (belowMin || aboveMax) {
      const range =
        lim.max === null
          ? `لازم تكون أكبر من ${lim.min}`
          : lim.exclusiveMin
            ? `لازم تكون أكبر من ${lim.min} وأقل من أو تساوي ${lim.max}`
            : `لازم تكون بين ${lim.min} و${lim.max}`;
      errors.push(`تحليل معمل «${ingredientName}»: ${lim.label} ${range} (القيمة المدخلة ${value}).`);
    }
  }
  return errors;
}

/** يتحقق من كل تحليل معمل مدخل (مفاتيحه id الخامة أو اسمها). */
export function validateLabValues(lab = {}, ingredientList = []) {
  const errors = [];
  for (const [key, patch] of Object.entries(lab || {})) {
    const ing = ingredientList.find((i) => String(i.id) === String(key) || i.name === key);
    errors.push(...validateLabPatch(patch, ing ? ing.name : `خامة ${key}`));
  }
  return errors;
}

// حد أقصى لنسبة الخشن من المادة الجافة — قيم أحمد لكل فئة (٥:٢٥ ص، ١٢ ديسمبر ٢٠٢٦).
// متعمّد أن تكون هنا في المحرك لا في requirements.json بناءً على طلبه؛ وتنتقل إلى JSON في أي وقت إن طلب ذلك.
export const FORAGE_MAX_PCT = Object.freeze({
  'حلاب 15 لتر': 70,
  'حلاب 25 لتر': 65,
  'حلاب 35 لتر': 60,
  'جاموس حلاب': 70,
  'جاف (أكثر من 3 أسابيع)': 85,
  'انتظار ولادة': 75,
  'عجلات إحلال': 75,
  'تسمين بداية 150-250': 55,
  'تسمين نمو 250-350': 45,
  'تسمين تشطيب +350': 35,
  'تسمين عجول جاموس': 50,
});
export const UREA_NAMES = Object.freeze(['يوريا', 'urea', 'اليوريا']); // قاعدة "اليوريا": غير مدرجة في النسخة الأولى

// قاعدة "غير مغطى" — تُعرض للمستخدم كما هي ولا يحسبها المحرك
export const NOT_COVERED_AR = Object.freeze([
  'عجول أقل من 150 كجم',
  'الطلايق',
  'أول 3 أسابيع حليب',
  'الإجهاد الحراري',
  'المعادن الصغرى',
]);

// قاعدة "الاحتياجات": نسب CP و TDN حالياً حسب الفئة، وحسابها من الوزن ومعدل النمو لم يُنفذ بعد
export const NEEDS_NOTE_AR =
  'احتياجات CP و TDN مأخوذة من جدول الفئة في requirements.json، وحسابها من الوزن ومعدل النمو (NASEM) لم يُنفذ بعد.';

const NUTRIENT_KEYS = ['dm_pct', 'cp_pct', 'tdn_pct', 'ndf_pct', 'starch_pct', 'ee_pct', 'ca_pct', 'p_pct'];
const TOL = 0.01;          // سماحية المقارنة بعد الحل (نقطة مئوية)
const VIOL_TOL = 0.02;     // أقل كسر يُعتبر كسراً حقيقياً في التشخيص

// ── أدوات صغيرة ──────────────────────────────────────────────────────────────
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const hasValue = (v) => v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v));
const isForage = (i) => i.category === FORAGE_CATEGORY;
const isCotton = (i) => COTTON_IDS.includes(Number(i.id));
const varOf = (i) => `x${i.id}`;
const round = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);

/** يقرأ قيمة من خريطة مفاتيحها إما id الخامة أو اسمها. */
function pick(map, ing) {
  if (!map) return undefined;
  if (map[ing.id] !== undefined && map[ing.id] !== null) return map[ing.id];
  if (map[String(ing.id)] !== undefined && map[String(ing.id)] !== null) return map[String(ing.id)];
  if (map[ing.name] !== undefined && map[ing.name] !== null) return map[ing.name];
  return undefined;
}

function invalid(message_ar, extra = {}) {
  return { ok: false, status: 'invalid', message_ar, ...extra };
}

// ── تجهيز السياق: دمج تحليل المعمل + الأسعار + الحدود + الجرعات الثابتة ────────
function prepare(input) {
  const { category, ingredients, requirements, bounds, prices = {}, lab = {}, fixedDoses = {}, enabledIngredients } = input;
  const warnings = [];

  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    return { error: invalid('بيانات الخامات (ingredients.json) غير محمّلة.') };
  }
  if (!Array.isArray(requirements) || requirements.length === 0) {
    return { error: invalid('بيانات الاحتياجات (requirements.json) غير محمّلة.') };
  }

  const req = requirements.find((r) => r.category === category);
  if (!req) {
    return {
      error: invalid(`فئة غير معروفة: «${category}». الفئات المتاحة: ${requirements.map((r) => r.category).join('، ')}`),
    };
  }

  // الخامات المفعّلة
  let enabled = ingredients;
  if (Array.isArray(enabledIngredients) && enabledIngredients.length > 0) {
    const wanted = new Set(enabledIngredients.map((v) => String(v)));
    enabled = ingredients.filter((i) => wanted.has(String(i.id)) || wanted.has(i.name));
    const known = new Set(enabled.flatMap((i) => [String(i.id), i.name]));
    const unknown = [...wanted].filter((w) => !known.has(w));
    if (unknown.length > 0) {
      return { error: invalid(`خامات غير موجودة في ingredients.json: ${unknown.join('، ')}`) };
    }
  }
  if (enabled.length === 0) return { error: invalid('لا توجد خامات مفعّلة.') };

  const urea = enabled.filter((i) => UREA_NAMES.includes(String(i.name).trim()));
  if (urea.length > 0) {
    return {
      error: invalid(
        `اليوريا غير مدرجة في النسخة الأولى (قاعدة "اليوريا" في engine_rules.json). شيلها من الخامات المفعّلة.`,
        { ingredients: urea.map((i) => i.name) },
      ),
    };
  }

  // تحقق من منطق تحليل المعمل قبل ما يستخدم في الحساب
  const labErrors = validateLabValues(lab, ingredients);
  if (labErrors.length > 0) {
    return { error: invalid(`قيم تحليل المعمل غير منطقية: ${labErrors.join(' ')}`, { lab_errors: labErrors }) };
  }

  // تحليل المعمل يحل محل القيمة المرجعية (قاعدة "DM الفعلي")
  const ing = enabled.map((base) => {
    const patch = pick(lab, base) || {};
    const out = { ...base };
    const overridden = [];
    for (const key of NUTRIENT_KEYS) {
      const raw = patch[key];
      if (raw === undefined || raw === null || raw === '') continue;
      if (!Number.isFinite(Number(raw))) continue;
      out[key] = Number(raw);
      overridden.push(key);
    }
    out.lab_overridden = overridden;
    return out;
  });

  const badDm = ing.filter((i) => !(num(i.dm_pct) > 0));
  if (badDm.length > 0) {
    return { error: invalid(`خامات بنسبة مادة جافة صفر أو غير صحيحة: ${badDm.map((i) => i.name).join('، ')}`) };
  }

  // الأسعار (ج.م لكل كجم طازج)
  const priceOf = {};
  const missingPrices = [];
  for (const i of ing) {
    const p = pick(prices, i);
    if (p === undefined || p === null || p === '' || !Number.isFinite(Number(p))) {
      priceOf[i.id] = 0;
      missingPrices.push(i.name);
    } else {
      priceOf[i.id] = Number(p);
    }
  }
  if (missingPrices.length > 0) {
    warnings.push(`لا يوجد سعر لهذه الخامات فحسبتها بسعر صفر: ${missingPrices.join('، ')}. النتيجة رخيصة على غير الحقيقة.`);
  }

  // الحدود لكل فئة (bounds.json)
  const catBounds = bounds ? bounds[category] : undefined;
  if (!catBounds) warnings.push(`لا توجد حدود خامات لفئة «${category}» في bounds.json، فاستخدمت 0–100%.`);
  if (!Number.isFinite(FORAGE_MAX_PCT[req.category])) {
    warnings.push(`لا يوجد حد أقصى للخشن لفئة «${req.category}» في جدول المحرك، فالقيد غير مطبق.`);
  }

  const boundsOf = {};
  const doses = {};
  for (const i of ing) {
    const b = (catBounds && catBounds[i.name]) || { min_dm_pct: 0, max_dm_pct: 100 };
    let lo = num(b.min_dm_pct);
    let hi = b.max_dm_pct === undefined || b.max_dm_pct === null ? 100 : num(b.max_dm_pct);
    if (!(catBounds && catBounds[i.name])) {
      warnings.push(`الخامة «${i.name}» غير موجودة في bounds.json لهذه الفئة، فاستخدمت 0–100%.`);
    }
    // جرعة ثابتة قابلة للتعديل: الملح والبريمكس (قاعدة "الملح والبريمكس")
    const isFixed = i.name === SALT_NAME || i.name === PREMIX_NAME;
    const override = pick(fixedDoses, i);
    if (isFixed) {
      const dose = override !== undefined && Number.isFinite(Number(override)) ? Number(override) : (lo === hi ? lo : DEFAULT_FIXED_DOSE_PCT);
      const lim = DOSE_LIMITS[i.name];
      if (lim && (dose < lim.min - 1e-9 || dose > lim.max + 1e-9)) {
        return {
          error: invalid(
            `جرعة «${i.name}» خارج حدود الإدخال التقنية في التطبيق (${lim.min}–${lim.max}% من المادة الجافة). هذه الحدود قابلة للتعديل في DOSE_LIMITS وتنظّم الإدخال فقط، وليست توصية تغذية. القيمة المدخلة: ${dose}%.`,
            { dose_limits: lim },
          ),
        };
      }
      doses[i.id] = dose;
      lo = dose;
      hi = dose;
    } else {
      doses[i.id] = null;
    }
    if (lo > hi + 1e-9) {
      return { error: invalid(`حدود متناقضة للخامة «${i.name}»: الحد الأدنى ${lo} أكبر من الأقصى ${hi}.`) };
    }
    boundsOf[i.id] = { lo, hi };
  }

  return {
    ctx: { ...input, ing, req, catBounds, priceOf, boundsOf, doses, dmi: num(req.dmi_kg_day), warnings },
  };
}

// ── بناء صفوف القيود ─────────────────────────────────────────────────────────
function buildRows(ctx) {
  const { ing, req, boundsOf } = ctx;
  const rows = [];
  const forage = ing.filter(isForage);
  const cotton = ing.filter(isCotton);
  const sumCoefs = () => Object.fromEntries(ing.map((i) => [varOf(i), 1]));
  const nutCoefs = (list, key) => {
    const o = {};
    for (const i of list) {
      const c = num(i[key]) / 100;
      if (c !== 0) o[varOf(i)] = c;
    }
    return o;
  };
  const shareCoefs = (list) => Object.fromEntries(list.map((i) => [varOf(i), 1]));

  // ١) مجموع الخلطة: مجموع نسب المادة الجافة = 100% (طرفان)
  rows.push({ id: 'sum_lo', pair: 'sum100', kind: 'ge', rhs: 100, coefs: sumCoefs(), weight: 1000, label: 'مجموع نسب المادة الجافة = 100%' });
  rows.push({ id: 'sum_hi', pair: 'sum100', kind: 'le', rhs: 100, coefs: sumCoefs(), weight: 1000, label: 'مجموع نسب المادة الجافة = 100%' });

  // ٢) البروتين الخام
  rows.push({ id: 'cp_min', kind: 'ge', rhs: req.cp_min_pct, coefs: nutCoefs(ing, 'cp_pct'), weight: 1, label: 'البروتين الخام CP' });
  rows.push({ id: 'cp_max', kind: 'le', rhs: req.cp_max_pct, coefs: nutCoefs(ing, 'cp_pct'), weight: 1, label: 'البروتين الخام CP' });

  // ٣) الطاقة TDN
  rows.push({ id: 'tdn_min', kind: 'ge', rhs: req.tdn_min_pct, coefs: nutCoefs(ing, 'tdn_pct'), weight: 1, label: 'TDN' });

  // ٤) NDF
  rows.push({ id: 'ndf_min', kind: 'ge', rhs: req.ndf_min_pct, coefs: nutCoefs(ing, 'ndf_pct'), weight: 1, label: 'NDF' });
  rows.push({ id: 'ndf_max', kind: 'le', rhs: req.ndf_max_pct, coefs: nutCoefs(ing, 'ndf_pct'), weight: 1, label: 'NDF' });

  // ٥) NDF من الخشن فقط
  rows.push({ id: 'forage_ndf_min', kind: 'ge', rhs: req.forage_ndf_min_pct, coefs: nutCoefs(forage, 'ndf_pct'), weight: 1, label: 'NDF من الخشن' });

  // ٦) نسبة الخشن: حد أدنى من requirements.json + حد أقصى من جدول المحرك
  rows.push({ id: 'forage_min', kind: 'ge', rhs: req.forage_min_pct, coefs: shareCoefs(forage), weight: 1, label: 'نسبة الخشن (أدنى)' });
  const forageMax = FORAGE_MAX_PCT[req.category];
  if (Number.isFinite(forageMax)) {
    rows.push({ id: 'forage_max', kind: 'le', rhs: forageMax, coefs: shareCoefs(forage), weight: 1, label: 'نسبة الخشن (أقصى)' });
  }

  // ٧) النشا: حد أدنى (اختياري في requirements.json) وحد أقصى
  if (hasValue(req.starch_min_pct)) {
    rows.push({ id: 'starch_min', kind: 'ge', rhs: Number(req.starch_min_pct), coefs: nutCoefs(ing, 'starch_pct'), weight: 1, label: 'النشا (أدنى)' });
  }
  rows.push({ id: 'starch_max', kind: 'le', rhs: req.starch_max_pct, coefs: nutCoefs(ing, 'starch_pct'), weight: 1, label: 'النشا' });

  // ٨) الدهن الخام
  rows.push({ id: 'ee_max', kind: 'le', rhs: req.ee_max_pct, coefs: nutCoefs(ing, 'ee_pct'), weight: 1, label: 'الدهن الخام EE' });

  // ٩) الكالسيوم والفوسفور
  rows.push({ id: 'ca_min', kind: 'ge', rhs: req.ca_min_pct, coefs: nutCoefs(ing, 'ca_pct'), weight: 1, label: 'الكالسيوم Ca' });
  rows.push({ id: 'ca_max', kind: 'le', rhs: req.ca_max_pct, coefs: nutCoefs(ing, 'ca_pct'), weight: 1, label: 'الكالسيوم Ca' });
  rows.push({ id: 'p_min', kind: 'ge', rhs: req.p_min_pct, coefs: nutCoefs(ing, 'p_pct'), weight: 1, label: 'الفوسفور P' });

  // ١٠) Ca:P
  const capCoefs = {};
  for (const i of ing) {
    const c = (num(i.ca_pct) - req.ca_p_min_ratio * num(i.p_pct)) / 100;
    if (c !== 0) capCoefs[varOf(i)] = c;
  }
  rows.push({ id: 'ca_p_min', kind: 'ge', rhs: 0, coefs: capCoefs, weight: 1, label: 'نسبة Ca:P' });

  // ١٠ب) Ca:P حد أقصى: Σ x_i × (Ca_i − max × P_i) ≤ 0  ⇔  Ca ÷ P ≤ max
  if (hasValue(req.ca_p_max_ratio)) {
    const capMax = Number(req.ca_p_max_ratio);
    const capMaxCoefs = {};
    for (const i of ing) {
      const c = (num(i.ca_pct) - capMax * num(i.p_pct)) / 100;
      if (c !== 0) capMaxCoefs[varOf(i)] = c;
    }
    rows.push({ id: 'ca_p_max', kind: 'le', rhs: 0, coefs: capMaxCoefs, weight: 1, label: 'نسبة Ca:P (أقصى)' });
  }

  // ١١) منتجات القطن (كسب + بذرة) — الحد لكل فئة (12% للحلاب والتشطيب، 8% لبداية التسمين، 15% افتراضي)
  rows.push({ id: 'cotton_max', kind: 'le', rhs: cottonMaxOf(req), coefs: shareCoefs(cotton), weight: 1, label: 'منتجات القطن' });

  // ١٢) مادة جافة الخلطة: 100/Σ(x_i/dm_i) ≥ الحد  ⇔  Σ x_i/dm_i ≤ 100/الحد
  const dmCoefs = {};
  for (const i of ing) dmCoefs[varOf(i)] = 1 / num(i.dm_pct);
  rows.push({
    id: 'ration_dm_min',
    kind: 'le',
    rhs: 100 / req.ration_dm_min_pct,
    coefs: dmCoefs,
    weight: 100 * (req.ration_dm_min_pct / 100) ** 2, // ١ نقطة مادة جافة ≈ وزن ١
    label: 'مادة جافة الخلطة',
  });

  // ١٣) حدود كل خامة على حدة (bounds.json + الجرعات الثابتة)
  for (const i of ing) {
    const { lo, hi } = boundsOf[i.id];
    rows.push({ id: `bmin_${i.id}`, kind: 'ge', rhs: lo, coefs: { [varOf(i)]: 1 }, weight: 1, bound: true, ingId: i.id, label: `الحد الأدنى ${i.name}` });
    rows.push({ id: `bmax_${i.id}`, kind: 'le', rhs: hi, coefs: { [varOf(i)]: 1 }, weight: 1, bound: true, ingId: i.id, label: `الحد الأقصى ${i.name}` });
  }

  return rows;
}

// ── بناء الموديل لجافاسكريبت-lp-solver ───────────────────────────────────────
// ملاحظة: javascript-lp-solver (v1) لا يدعم حدوداً عليا/دنيا على المتغير نفسه،
// فالحدود كلها صفوف قيود (bmin_/bmax_) — وهذا أيضاً ما يجعل التشخيص قادراً على إزالة
// قيد واحد ومعرفة إن كانت المشكلة فيه وحده.
function buildModel(ctx, rows, { withSlack = false, slackOnly = null, skip = null } = {}) {
  const { ing, priceOf, dmi } = ctx;
  const costScale = withSlack ? 1e-6 : 1;
  const variables = {};
  const constraints = {};

  for (const i of ing) {
    variables[varOf(i)] = { cost: ((priceOf[i.id] || 0) * dmi) / num(i.dm_pct) * costScale };
  }

  for (const row of rows) {
    if (skip && skip.has(row.id)) continue;
    constraints[row.id] = row.kind === 'ge' ? { min: row.rhs } : { max: row.rhs };
    for (const [vn, coef] of Object.entries(row.coefs)) {
      if (!variables[vn] || coef === 0) continue;
      variables[vn][row.id] = coef;
    }
    if (withSlack && (!slackOnly || slackOnly.has(row.id))) {
      const sn = `s_${row.id}`;
      variables[sn] = { cost: row.weight ?? 1, min: 0 };
      variables[sn][row.id] = row.kind === 'ge' ? 1 : -1;
    }
  }

  return { optimize: 'cost', opType: 'min', constraints, variables };
}

function run(model) {
  try {
    const res = solver.Solve(model);
    return res || { feasible: false };
  } catch (err) {
    return { feasible: false, error: String((err && err.message) || err) };
  }
}

// javascript-lp-solver v1 يرجع قيم المتغيرات على مستوى الكائن نفسه مع result = قيمة الهدف
// (يعني: { feasible, result: <objective>, bounded, x1: 12, x2: 30, ... })
function extractX(ctx, solveResult) {
  const x = {};
  for (const i of ctx.ing) {
    const v = solveResult ? solveResult[varOf(i)] : undefined;
    x[i.id] = Number.isFinite(v) && v > 1e-7 ? Number(v) : 0;
  }
  return x;
}

function extractSlacks(rows, solveResult) {
  const s = {};
  for (const row of rows) {
    const v = solveResult ? solveResult[`s_${row.id}`] : undefined;
    s[row.id] = Number.isFinite(v) && v > 1e-9 ? Number(v) : 0;
  }
  return s;
}

function rowValue(row, x) {
  let s = 0;
  for (const [vn, coef] of Object.entries(row.coefs)) {
    const id = Number(String(vn).slice(1));
    s += coef * (x[id] || 0);
  }
  return s;
}

// ── الحسابات النهائية من الحل ────────────────────────────────────────────────
export function metrics(ctx, x) {
  const { ing, req, priceOf, dmi } = ctx;
  const forage = ing.filter(isForage);
  const cotton = ing.filter(isCotton);
  const pct = (key, list = ing) => list.reduce((s, i) => s + (x[i.id] || 0) * num(i[key]), 0) / 100;
  const share = (list) => list.reduce((s, i) => s + (x[i.id] || 0), 0);
  const invDm = ing.reduce((s, i) => s + (x[i.id] || 0) / num(i.dm_pct), 0);
  const ca = pct('ca_pct');
  const p = pct('p_pct');
  const lines = ing.map((i) => {
    const pctDm = x[i.id] || 0;
    const asFed = (pctDm * dmi) / num(i.dm_pct);
    return {
      id: i.id,
      name: i.name,
      category: i.category,
      pct_dm: round(pctDm, 4),
      dm_pct: num(i.dm_pct),
      as_fed_kg: round(asFed, 4),
      price: priceOf[i.id] || 0,
      cost: round(asFed * (priceOf[i.id] || 0), 3),
      fixed_dose: ctx.doses[i.id] !== null,
      confidence: i.confidence,
      sources: i.sources,
      lab_overridden: i.lab_overridden || [],
    };
  });
  const costPerDay = lines.reduce((s, r) => s + r.as_fed_kg * r.price, 0);
  const asFedTotal = lines.reduce((s, r) => s + r.as_fed_kg, 0);
  return {
    sum_dm_pct: share(ing),
    cp_pct: pct('cp_pct'),
    tdn_pct: pct('tdn_pct'),
    ndf_pct: pct('ndf_pct'),
    starch_pct: pct('starch_pct'),
    ee_pct: pct('ee_pct'),
    ca_pct: ca,
    p_pct: p,
    ca_p_ratio: p > 1e-9 ? ca / p : Infinity,
    // peNDF = مجموع (النسبة × NDF × معامل الفعالية الفيزيائية PEF) ÷ 100 — قيمة معلوماتية،
    // لا يوجد لها حد في requirements.json فليست قيداً في المعادلة.
    pendf_pct: ing.reduce((s2, i) => s2 + (x[i.id] || 0) * num(i.ndf_pct) * (Number.isFinite(Number(i.pef)) ? Number(i.pef) : 0), 0) / 100,
    forage_pct: share(forage),
    forage_ndf_pct: pct('ndf_pct', forage),
    cotton_pct: share(cotton),
    ration_dm_pct: invDm > 1e-9 ? 100 / invDm : 0,
    dmi_kg_day: dmi,
    as_fed_total_kg: asFedTotal,
    cost_per_day: costPerDay,
    cost_per_kg_dm: dmi > 0 ? costPerDay / dmi : 0,
    lines,
  };
}

/** قائمة فحص القيود — نفس ترتيب engine_rules و requirements. */
function buildChecks(ctx, m) {
  const req = ctx.req;
  const checks = [];
  const add = (id, label, cmp, actual, limit, unit = '% من المادة الجافة') => {
    const ok = cmp === 'ge' ? actual >= limit - TOL : cmp === 'le' ? actual <= limit + TOL : Math.abs(actual - limit) <= TOL;
    checks.push({ id, label, cmp, actual: round(actual, 4), limit, unit, ok });
  };
  add('sum100', 'مجموع نسب المادة الجافة', 'eq', m.sum_dm_pct, 100);
  add('cp_min', 'البروتين الخام CP (أدنى)', 'ge', m.cp_pct, req.cp_min_pct);
  add('cp_max', 'البروتين الخام CP (أقصى)', 'le', m.cp_pct, req.cp_max_pct);
  add('tdn_min', 'الطاقة TDN (أدنى)', 'ge', m.tdn_pct, req.tdn_min_pct);
  add('ndf_min', 'NDF (أدنى)', 'ge', m.ndf_pct, req.ndf_min_pct);
  add('ndf_max', 'NDF (أقصى)', 'le', m.ndf_pct, req.ndf_max_pct);
  add('forage_ndf_min', 'NDF من الخشن (أدنى)', 'ge', m.forage_ndf_pct, req.forage_ndf_min_pct);
  add('forage_min', 'نسبة الخشن (أدنى)', 'ge', m.forage_pct, req.forage_min_pct);
  const forageMax = FORAGE_MAX_PCT[req.category];
  if (Number.isFinite(forageMax)) add('forage_max', 'نسبة الخشن (أقصى)', 'le', m.forage_pct, forageMax);
  if (hasValue(req.starch_min_pct)) add('starch_min', 'النشا (أدنى)', 'ge', m.starch_pct, Number(req.starch_min_pct));
  add('starch_max', 'النشا (أقصى)', 'le', m.starch_pct, req.starch_max_pct);
  add('ee_max', 'الدهن الخام EE (أقصى)', 'le', m.ee_pct, req.ee_max_pct);
  add('ca_min', 'الكالسيوم Ca (أدنى)', 'ge', m.ca_pct, req.ca_min_pct);
  add('ca_max', 'الكالسيوم Ca (أقصى)', 'le', m.ca_pct, req.ca_max_pct);
  add('p_min', 'الفوسفور P (أدنى)', 'ge', m.p_pct, req.p_min_pct);
  add('ca_p_min', 'نسبة Ca:P (أدنى)', 'ge', m.ca_p_ratio, req.ca_p_min_ratio, 'نسبة');
  if (hasValue(req.ca_p_max_ratio)) add('ca_p_max', 'نسبة Ca:P (أقصى)', 'le', m.ca_p_ratio, Number(req.ca_p_max_ratio), 'نسبة');
  add('cotton_max', 'منتجات القطن (أقصى)', 'le', m.cotton_pct, cottonMaxOf(req));
  add('ration_dm_min', 'مادة جافة الخلطة (أدنى)', 'ge', m.ration_dm_pct, req.ration_dm_min_pct, '% مادة جافة للخلطة');
  return checks;
}

/** القيمة والحد بوحدات طبيعية لعرض سبب الفشل. */
function present(ctx, row, x) {
  const { req } = ctx;
  if (row.id === 'ration_dm_min') {
    const s = rowValue(row, x);
    return { label: 'مادة جافة الخلطة', actual: s > 1e-9 ? 100 / s : 0, limit: req.ration_dm_min_pct, unit: '% مادة جافة للخلطة', cmp: 'ge' };
  }
  if (row.id === 'ca_p_min') {
    const m = metrics(ctx, x);
    return { label: 'نسبة Ca:P', actual: m.ca_p_ratio, limit: req.ca_p_min_ratio, unit: 'نسبة', cmp: 'ge' };
  }
  if (row.id === 'ca_p_max') {
    const m = metrics(ctx, x);
    return { label: 'نسبة Ca:P (أقصى)', actual: m.ca_p_ratio, limit: Number(req.ca_p_max_ratio), unit: 'نسبة', cmp: 'le' };
  }
  if (row.bound) {
    const i = ctx.ing.find((v) => v.id === row.ingId);
    return {
      label: (row.kind === 'ge' ? 'الحد الأدنى لـ ' : 'الحد الأقصى لـ ') + (i ? i.name : row.label),
      actual: x[row.ingId] || 0,
      limit: row.rhs,
      unit: '% من المادة الجافة',
      cmp: row.kind,
    };
  }
  return {
    label: row.pair === 'sum100' ? 'مجموع نسب المادة الجافة' : row.label,
    actual: rowValue(row, x),
    limit: row.pair === 'sum100' ? 100 : row.rhs,
    unit: '% من المادة الجافة',
    cmp: row.kind,
  };
}

function arabicBlockers(list) {
  return list
    .map((b) => `«${b.label}»: المطلوب ${b.cmp === 'ge' ? 'لا يقل عن' : 'لا يزيد عن'} ${round(b.limit, 2)}، وأقصى ما أمكن الوصول له ${round(b.actual, 2)} ${b.unit}`)
    .join(' — ');
}

// ── الواجهة الرئيسية ─────────────────────────────────────────────────────────
/**
 * @param {object} input
 * @param {string} input.category            اسم الفئة كما في requirements.json
 * @param {object} input.prices              أسعار طازجة (ج.م/كجم) بمفتاح id أو اسم الخامة
 * @param {Array}  [input.enabledIngredients] الخامات المفعّلة (id أو اسم) — الافتراضي كل الخامات
 * @param {object} [input.lab]               تحليل معمل يحل محل القيم المرجعية: { [id|name]: {dm_pct, cp_pct, ...} }
 * @param {object} [input.fixedDoses]        تعديل جرعة الملح/البريمكس الثابتة: { 'ملح طعام': 0.6 }
 * @param {Array}  input.ingredients         ingredients.json
 * @param {Array}  input.requirements        requirements.json
 * @param {object} input.bounds              bounds.json
 * @param {Array}  [input.engineRules]       engine_rules.json (للتوثيق فقط، القواعد مطبقة في الكود)
 */
export function solveRation(input = {}) {
  const prepared = prepare(input);
  if (prepared.error) return prepared.error;
  const ctx = prepared.ctx;
  const rows = buildRows(ctx);

  // ١) حل صارم بدون أي تساهل
  const hard = run(buildModel(ctx, rows));
  let x = hard.feasible ? extractX(ctx, hard) : null;
  let m = x ? metrics(ctx, x) : null;
  let checks = m ? buildChecks(ctx, m) : [];
  let verified = m ? checks.every((c) => c.ok) : false;

  // ١ب) الحد الأدنى العملي: لو الحل بيستخدم خامة بنسبة أقل من 1% من المادة الجافة،
  //     نحاول رفعها إلى 1% بنفس القيود، ونقبل المحاولة فقط إن لم تزد التكلفة عن 2%.
  let practical = null;
  if (verified) {
    const polished = applyPracticalMinimum(ctx, rows, m);
    if (polished) {
      x = polished.x;
      m = polished.m;
      checks = polished.checks;
      verified = checks.every((c) => c.ok);
      if (verified) practical = { applied: polished.names, cost_increase: round(polished.increase, 3) };
    }
  }
  const small = m ? smallInclusions(ctx, m).map((l) => ({ name: l.name, pct_dm: round(l.pct_dm, 2) })) : [];

  const base = {
    category: ctx.req.category,
    requirements: ctx.req,
    dmi_kg_day: ctx.dmi,
    warnings: [...ctx.warnings],
    notes: [NEEDS_NOTE_AR, `غير مغطى في هذه النسخة: ${NOT_COVERED_AR.join('، ')}.`],
    not_covered: [...NOT_COVERED_AR],
    rules: Array.isArray(input.engineRules) ? input.engineRules : [],
  };

  if (hard.feasible && m && verified) {
    const lowConfidence = m.lines.filter((l) => l.pct_dm > 0.05 && l.confidence === 'منخفضة').map((l) => l.name);
    if (lowConfidence.length > 0) {
      base.warnings.push(`قيم تقديرية (ثقة منخفضة) في الخلطة: ${lowConfidence.join('، ')}. تظهر للمستخدم أنها تقديرية.`);
    }
    const overridden = m.lines.filter((l) => l.lab_overridden.length > 0);
    if (overridden.length > 0) {
      base.warnings.push(`استُخدم تحليل معمل بدل القيمة المرجعية لـ: ${overridden.map((l) => `${l.name} (${l.lab_overridden.join('، ')})`).join(' | ')}`);
    }
    return {
      ...base,
      ok: true,
      status: 'optimal',
      feasible: true,
      verified,
      message_ar: `تم إيجاد أقل تكلفة: ${round(m.cost_per_day, 2)} ج.م/يوم.`,
      cost_per_day: round(m.cost_per_day, 3),
      cost_per_kg_dm: round(m.cost_per_kg_dm, 3),
      cost_per_ton_as_fed: round(m.as_fed_total_kg > 1e-9 ? (m.cost_per_day * 1000) / m.as_fed_total_kg : 0, 2),
      as_fed_total_kg: round(m.as_fed_total_kg, 3),
      ration_dm_pct: round(m.ration_dm_pct, 2),
      nutrients: {
        cp_pct: round(m.cp_pct, 3),
        tdn_pct: round(m.tdn_pct, 3),
        ndf_pct: round(m.ndf_pct, 3),
        forage_ndf_pct: round(m.forage_ndf_pct, 3),
        forage_pct: round(m.forage_pct, 3),
        starch_pct: round(m.starch_pct, 3),
        ee_pct: round(m.ee_pct, 3),
        ca_pct: round(m.ca_pct, 4),
        p_pct: round(m.p_pct, 4),
        ca_p_ratio: round(m.ca_p_ratio, 3),
        cotton_pct: round(m.cotton_pct, 3),
        pendf_pct: round(m.pendf_pct, 3),
      },
      ingredients: m.lines.filter((l) => l.pct_dm > 1e-6).sort((a, b) => b.pct_dm - a.pct_dm),
      checks,
      practical_minimum: {
        threshold_pct: PRACTICAL_MIN_PCT,
        applied: practical ? practical.applied : [],
        cost_increase: practical ? practical.cost_increase : 0,
        small,
      },
      recommendations: recommendationsFor(ctx, m, x),
      advisories: advisoriesFor(ctx, m, x),
      solution: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v, 6)])),
    };
  }

  // ٢) لا يوجد حل → تشخيص بمتغيرات تساهل، بدون تخفيف أي حد
  return diagnose(ctx, rows, hard, base);
}

/** خامات (خشن/مركز) دخلت الخلطة بنسبة أقل من الحد الأدنى العملي وممكن تترفع لـ1%. */
function smallInclusions(ctx, m) {
  return m.lines.filter(
    (l) =>
      l.pct_dm > 1e-6 &&
      l.pct_dm < PRACTICAL_MIN_PCT - 1e-9 &&
      !l.fixed_dose &&
      l.category !== 'إضافة' &&
      ctx.boundsOf[l.id] &&
      ctx.boundsOf[l.id].hi >= PRACTICAL_MIN_PCT - 1e-9,
  );
}

/**
 * محاولة رفع الخامات الصغيرة لحد أدنى 1% من المادة الجافة.
 * تُكرَّر حتى 3 مرات: كل مرة تضيف الخامات التي ما زالت صغيرة وتعيد الحل، لأن رفع خامة
 * قد يجعل خامة أخرى تنزل تحت 1%. تُقارن التكلفة بالأصل، وإن زادت أكثر من 2%
 * أو لم يوجد حل أو وُجد قيد مكسور، تُرجع آخر حل مقبول (أو null إن لم يوجد).
 */
function applyPracticalMinimum(ctx, rows, m0) {
  const targets = new Map();
  let best = null;
  for (let iter = 0; iter < 3; iter += 1) {
    const base = best ? best.m : m0;
    const flagged = smallInclusions(ctx, base).filter((l) => !targets.has(l.id));
    if (flagged.length === 0) break;
    for (const l of flagged) targets.set(l.id, Math.min(PRACTICAL_MIN_PCT, ctx.boundsOf[l.id].hi));
    const rows2 = rows.map((row) => {
      if (!row.bound || row.kind !== 'ge' || !targets.has(row.ingId)) return row;
      return { ...row, rhs: Math.max(row.rhs, targets.get(row.ingId)) };
    });
    const res = run(buildModel(ctx, rows2));
    if (!res.feasible) break;
    const x2 = extractX(ctx, res);
    const m2 = metrics(ctx, x2);
    const checks2 = buildChecks(ctx, m2);
    if (!checks2.every((c) => c.ok)) break;
    const increase = m2.cost_per_day - m0.cost_per_day;
    if (increase > m0.cost_per_day * PRACTICAL_MAX_COST_INCREASE + 1e-9) break;
    const names = [...targets.keys()].map((id) => (ctx.ing.find((i) => i.id === id) || {}).name).filter(Boolean);
    best = { x: x2, m: m2, checks: checks2, names, increase };
  }
  return best;
}

/** تنبيهات استشارية (جوسيبول وسموم فطرية) — للعرض فقط، وليست قيوداً في المعادلة. */
function advisoriesFor(ctx, m, x) {
  const out = [];
  const used = ctx.ing.filter((i) => (x[i.id] || 0) > 0.01);
  const cotton = used.filter(isCotton);
  if (cotton.length > 0) {
    const gossypol = cotton
      .filter((i) => i.free_gossypol !== null && i.free_gossypol !== undefined && String(i.free_gossypol).trim() !== '')
      .map((i) => `${i.name}: ${i.free_gossypol}%`);
    out.push({
      kind: 'gossypol',
      title: 'الجوسيبول الحر — تنبيه استشاري',
      text:
        `منتجات القطن في الخلطة ${round(m.cotton_pct, 1)}% من المادة الجافة (الحد ${cottonMaxOf(ctx.req)}%). ` +
        (gossypol.length > 0
          ? `الجوسيبول الحر في بياناتك مكتوب كنطاق نصي (${gossypol.join('، ')}) ولم يُطبَّق كقيد رقمي في المعادلة. `
          : '') +
        'راجع الطبيب قبل التثبيت، خصوصاً مع العجول الصغيرة والحلاب العالي.',
    });
  }
  const risky = used.filter((i) => i.mycotoxin_risk === 'عالي');
  if (risky.length > 0) {
    out.push({
      kind: 'mycotoxin',
      title: 'السموم الفطرية — تنبيه استشاري',
      text:
        `خامات في الخلطة مخاطرها الفطرية عالية في بياناتك: ${risky.map((i) => i.name).join('، ')}. ` +
        'حلّل عينة من كل دفعة، واضبط التخزين والرطوبة، خصوصاً في الصيف.',
    });
  }
  return out;
}

function recommendationsFor(ctx, m, x) {
  const out = [];
  const bicarb = ctx.ing.find((i) => i.name === BICARB_NAME);
  const bicarbPct = bicarb ? x[bicarb.id] || 0 : 0;
  const isCloseUp = ctx.req.category === 'انتظار ولادة';
  if (!isCloseUp && bicarbPct < 0.01) {
    const highStarch = m.starch_pct >= 0.9 * ctx.req.starch_max_pct;
    const lowRoughage = m.forage_ndf_pct <= ctx.req.forage_ndf_min_pct + 1 || m.ndf_pct <= ctx.req.ndf_min_pct + 1;
    if (highStarch || lowRoughage) {
      out.push(
        'النشا عالي أو الخشن قليل في الخلطة: يُنصح بإضافة بيكربونات صوديوم 0.75–1% من المادة الجافة (اختيارية، وتُعدّل حسب بطاقة المنتج).',
      );
    }
  }
  if (isCloseUp && bicarbPct > 0) {
    out.push('فئة انتظار ولادة: بدون بيكربونات حسب القاعدة، راجع حدود bounds.json.');
  }
  return out;
}

function diagnose(ctx, rows, hard, base) {
  const solveWithout = (skipSet) => run(buildModel(ctx, rows, { skip: skipSet }));

  // ٠) فحص بنيوي: هل الحدود نفسها تسمح بالوصول لـ 100%؟
  let sumMax = 0;
  let sumMin = 0;
  for (const i of ctx.ing) {
    sumMax += ctx.boundsOf[i.id].hi;
    sumMin += ctx.boundsOf[i.id].lo;
  }
  const structural = [];
  if (sumMax < 100 - 1e-9) {
    structural.push(
      `مجموع الحدود العليا للخامات المفعّلة ${round(sumMax, 2)}% فقط، والخلطة لازم تساوي 100% من المادة الجافة. زوّد خامة مفعّلة أو ارفع حد أعلى.`,
    );
  }
  if (sumMin > 100 + 1e-9) {
    structural.push(`مجموع الحدود الدنيا للخامات المفعّلة ${round(sumMin, 2)}% أكبر من 100%. قلّل حداً أدنى أو أزل خامة.`);
  }

  // ١) فلتر الحذف: نزيل كل قيد ليس له دخل في عدم وجود الحل.
  //    ما يتبقى = أصغر مجموعة قيود متعارضة (كل قيد فيها لازم لوقوع التعارض).
  const removed = new Set();
  for (const row of rows) {
    const trial = new Set(removed);
    trial.add(row.id);
    if (!solveWithout(trial).feasible) removed.add(row.id);
  }
  const iis = rows.filter((r) => !removed.has(r.id));
  const iisBounds = iis.filter((r) => r.bound);
  const iisRules = iis.filter((r) => !r.bound);

  // ٢) مقدار الكسر الأدنى لكل قيد احتياج في مجموعة التعارض:
  //    نخفف هذا القيد وحده بأقل قدر وقيود التعارض الباقية صارمة.
  const blockers = [];
  for (const row of iisRules) {
    const relaxed = run(buildModel(ctx, iis, { withSlack: true, slackOnly: new Set([row.id]) }));
    if (!relaxed.feasible) continue;
    const p = present(ctx, row, extractX(ctx, relaxed));
    const violation = p.cmp === 'ge' ? p.limit - p.actual : p.actual - p.limit;
    if (violation <= VIOL_TOL) continue;
    blockers.push({
      id: row.id,
      label: p.label,
      unit: p.unit,
      cmp: p.cmp,
      limit: round(p.limit, 3),
      actual: round(p.actual, 3),
      violation: round(violation, 3),
      bound: false,
    });
  }
  blockers.sort((a, b) => b.violation - a.violation);

  const participatingBounds = iisBounds.map((r) => ({
    id: r.id,
    label: r.label,
    limit: round(r.rhs, 3),
    cmp: r.kind,
    ingId: r.ingId,
  }));

  // ٣) رسالة عربية واضحة: القيد المتعارض ومقداره
  const short = (b) =>
    `«${b.label}» (المطلوب ${b.cmp === 'ge' ? '≥' : '≤'} ${round(b.limit, 2)}، أقصى ما أمكن ${round(b.actual, 2)}، الفرق ${round(b.violation, 2)} ${b.unit})`;
  const boundsText = participatingBounds.length
    ? ` الحدود المشاركة في التعارض: ${participatingBounds.map((b) => `${b.label} ${b.cmp === 'ge' ? '≥' : '≤'} ${b.limit}%`).join('، ')}.`
    : '';
  let message_ar;
  if (structural.length > 0) {
    message_ar = `لا يوجد حل: ${structural.join(' ')}${boundsText} لم أخفف أي حد تلقائياً.`;
  } else if (blockers.length === 1) {
    message_ar = `لا يوجد حل: القيد المتعارض هو ${short(blockers[0])}. لو رفعناه وحده لكان هناك حل.${boundsText} لم أخفف أي حد تلقائياً.`;
  } else if (blockers.length > 1) {
    const head = blockers.slice(0, 4).map(short).join('، ');
    const rest = blockers.length > 4 ? ` و${blockers.length - 4} قيود أخرى في نفس التعارض` : '';
    message_ar = `لا يوجد حل: ${blockers.length} قيود متعارضة معاً: ${head}${rest}.${boundsText} لم أخفف أي حد تلقائياً.`;
  } else if (participatingBounds.length > 0) {
    message_ar = `لا يوجد حل: حدود الخامات نفسها متعارضة.${boundsText} لم أخفف أي حد تلقائياً.`;
  } else {
    message_ar = 'لا يوجد حل لهذه الفئة مع الخامات والأسعار والحدود الحالية، ولم أستطع تحديد القيد المسؤول. راجع الحدود يدوياً.';
  }

  return {
    ...base,
    ok: false,
    status: 'infeasible',
    feasible: false,
    verified: false,
    message_ar,
    blockers,
    participating_bounds: participatingBounds,
    structural_problems_ar: structural,
    minimal_conflict_set: iis.map((r) => r.id),
    solver_note: hard.error || null,
    checks: [],
    ingredients: [],
  };
}

export default solveRation;
