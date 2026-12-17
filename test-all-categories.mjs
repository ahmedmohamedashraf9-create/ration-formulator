/**
 * اختبار المحرك: 11 فئة × (بسيلاج ذرة / بدون سيلاج ذرة) = 22 حل.
 * التشغيل:  npm run test:engine
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveRation, NOT_COVERED_AR, NEEDS_NOTE_AR } from '../src/engine/solveRation.js';
import { compareTraditionalMix, traditionalIngredientIds } from '../src/engine/traditionalMix.js';
import { computeAdditions, defaultAdditiveSettings } from '../src/lib/additives.js';
import { suggestIngredients } from '../src/lib/suggestions.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const load = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', f), 'utf8'));

const ingredients = load('ingredients.json');
const requirements = load('requirements.json');
const bounds = load('bounds.json');
const engineRules = load('engine_rules.json');
const sources = load('sources.json');
const pricesFile = load('prices.sample.json');
const prices = pricesFile.prices;

const SILAGE = 'سيلاج ذرة';
const withoutSilage = ingredients.filter((i) => i.name !== SILAGE).map((i) => i.id);

// ── أدوات طباعة ──────────────────────────────────────────────────────────────
const pad = (s, n) => String(s).padEnd(n);
const padr = (s, n) => String(s).padStart(n);
const n1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
const n2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const n3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : '—');
const line = (ch = '─', n = 118) => ch.repeat(n);

const results = [];
let hardFailures = 0;

for (const req of requirements) {
  for (const variant of ['بسيلاج', 'بدون سيلاج']) {
    const enabledIngredients = variant === 'بدون سيلاج' ? withoutSilage : undefined;
    const res = solveRation({
      category: req.category,
      prices,
      enabledIngredients,
      ingredients,
      requirements,
      bounds,
      engineRules,
    });
    // مقارنة الخلطة التقليدية: نفس المحرك على خامات محدودة وبنفس الأسعار
    const cmp = compareTraditionalMix({
      category: req.category,
      prices,
      enabledIngredients,
      ingredients,
      requirements,
      bounds,
      engineRules,
    });
    results.push({ variant, ...res, trad: cmp.status, tradCost: cmp.cost_per_day ?? null, tradNames: cmp.names });
    if (res.ok && !res.verified) hardFailures += 1;
  }
}

// ── الجدول الملخص ────────────────────────────────────────────────────────────
console.log('');
console.log(line('═'));
console.log('  محرك تركيب العليقة — نتائج الاختبار: 11 فئة × (بسيلاج / بدون سيلاج)');
console.log(`  الأسعار: ${pricesFile.note_ar.slice(0, 60)}...`);
console.log(line('═'));
console.log(
  pad('الفئة', 24) + pad('سيلاج', 7) + pad('الحالة', 11) + padr('ج.م/يوم', 9) + padr('MS%', 6) + padr('CP%', 6) +
  padr('TDN%', 6) + padr('NDF%', 6) + padr('NDFخ%', 7) + padr('خشن%', 7) + padr('نشا%', 6) + padr('Ca%', 6) +
  padr('P%', 6) + padr('Ca:P', 6) + padr('طازج كجم', 10) + padr('تقليدي', 9) + padr('وفر/يوم', 9),
);
console.log(line());
for (const r of results) {
  const n = r.nutrients || {};
  console.log(
    pad(r.category, 24) +
    pad(r.variant === 'بدون سيلاج' ? 'لا' : 'نعم', 7) +
    pad(r.ok ? 'حل مثالي' : 'لا يوجد حل', 11) +
    padr(r.ok ? n2(r.cost_per_day) : '—', 9) +
    padr(r.ok ? n1(r.ration_dm_pct) : '—', 6) +
    padr(r.ok ? n1(n.cp_pct) : '—', 6) +
    padr(r.ok ? n1(n.tdn_pct) : '—', 6) +
    padr(r.ok ? n1(n.ndf_pct) : '—', 6) +
    padr(r.ok ? n1(n.forage_ndf_pct) : '—', 7) +
    padr(r.ok ? n1(n.forage_pct) : '—', 7) +
    padr(r.ok ? n1(n.starch_pct) : '—', 6) +
    padr(r.ok ? n2(n.ca_pct) : '—', 6) +
    padr(r.ok ? n2(n.p_pct) : '—', 6) +
    padr(r.ok ? n2(n.ca_p_ratio) : '—', 6) +
    padr(r.ok ? n1(r.as_fed_total_kg) : '—', 10) +
    padr(r.tradCost !== null ? n2(r.tradCost) : '—', 9) +
    padr(r.ok && r.tradCost !== null ? n2(r.tradCost - r.cost_per_day) : '—', 9),
  );
}
console.log(line());

// ── التفاصيل: فحص كل قيد + الخلطة ────────────────────────────────────────────
const arrow = { ge: '≥', le: '≤', eq: '=' };
for (const r of results) {
  console.log('');
  console.log(line('─'));
  console.log(`  ${r.category} — ${r.variant}  |  المادة الجافة المأكولة ${r.dmi_kg_day} كجم/يوم  |  ثقة الاحتياجات: ${r.requirements.confidence}  |  مصادر: ${r.requirements.sources}`);
  console.log(line('─'));
  if (r.ok) {
    console.log(`  الحالة: حل مثالي  |  التكلفة ${n2(r.cost_per_day)} ج.م/يوم (${n2(r.cost_per_kg_dm)} ج.م/كجم مادة جافة)  |  ${n1(r.as_fed_total_kg)} كجم طازج  |  مادة جافة الخلطة ${n1(r.ration_dm_pct)}%`);
    const checkLine = r.checks.map((c) => `${c.label.replace(/\s*\(.*\)$/, '')} ${n2(c.actual)}${arrow[c.cmp]}${n2(c.limit)}${c.ok ? '✓' : '✗'}`).join('  ');
    console.log('  القيود: ' + checkLine);
    const bad = r.checks.filter((c) => !c.ok);
    if (bad.length > 0) console.log('  ✗ قيود خارج الحد: ' + bad.map((c) => `${c.label} ${n3(c.actual)} (الحد ${c.limit})`).join('، '));
    console.log('  الخلطة (نسبة من المادة الجافة | كجم طازج/يوم | السعر × الكمية = التكلفة):');
    for (const l of r.ingredients) {
      console.log(
        '    ' + pad(l.name, 24) + padr(n2(l.pct_dm), 7) + '%  ' + padr(n2(l.as_fed_kg), 8) + ' كجم  ' +
        padr(n2(l.price), 6) + ' × ' + padr(n2(l.as_fed_kg), 7) + ' = ' + padr(n2(l.cost), 8) + ' ج.م' +
        (l.fixed_dose ? '   [جرعة ثابتة]' : '') +
        (l.lab_overridden.length ? '   [تحليل معمل]' : ''),
      );
    }
    if (r.recommendations.length) console.log('  توصية: ' + r.recommendations.join(' | '));
    if (r.warnings.length) r.warnings.forEach((w) => console.log('  تنبيه: ' + w));
  } else if (r.status === 'infeasible') {
    console.log('  الحالة: لا يوجد حل');
    console.log('  ' + r.message_ar);
    for (const b of r.blockers) {
      console.log(`   • ${b.label}: المطلوب ${arrow[b.cmp]} ${n2(b.limit)}، أقصى ما أمكن ${n2(b.actual)} ${b.unit} (فرق ${n3(b.violation)})`);
    }
    if (r.broken_constraints.length) {
      console.log('  كل القيود المكسورة في حل التساهل: ' + r.broken_constraints.map((b) => `${b.label} (${n2(b.violation)})`).join('، '));
    }
    if (r.solver_note) console.log('  ملاحظة المحلل: ' + r.solver_note);
  } else {
    console.log('  الحالة: مدخلات غير صحيحة — ' + r.message_ar);
  }
}

// ── ملخص النهاية ─────────────────────────────────────────────────────────────
const ok = results.filter((r) => r.ok);
const inf = results.filter((r) => r.status === 'infeasible');
console.log('');
console.log(line('═'));
console.log(`  الخلاصة: ${ok.length} حل / ${results.length} محاولة — ${inf.length} بدون حل — ${results.length - ok.length - inf.length} مدخلات خاطئة`);
if (inf.length) {
  for (const r of inf) {
    console.log(`  • ${r.category} (${r.variant}): ${r.blockers.map((b) => b.label).join('، ') || 'غير محدد'}`);
  }
}
console.log('  ' + NEEDS_NOTE_AR);
console.log('  غير مغطى: ' + NOT_COVERED_AR.join('، '));
console.log('  المصادر: ' + sources.length + ' مرجع في sources.json');
console.log(line('═'));

// ── فحوص إضافية للمحرك (تحليل معمل، جرعة ثابتة، أسعار بالـ id، تشخيص الفشل) ──
console.log('');
console.log(line('═'));
console.log('  فحوص إضافية للمحرك');
console.log(line());
const checks = [];
const addCheck = (name, pass, detail) => {
  checks.push({ name, pass, detail });
  console.log(`  ${pass ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};
const base = { category: 'حلاب 25 لتر', prices, ingredients, requirements, bounds, engineRules };
const plain = solveRation(base);

// ١) تحليل معمل: DM سيلاج 40% بدل 32% لازم يغيّر مادة جافة الخلطة
const labDm = solveRation({ ...base, lab: { 1: { dm_pct: 40 } } });
const silageLine = labDm.ingredients.find((l) => l.name === SILAGE);
addCheck(
  'تحليل المعمل يحل محل القيمة المرجعية (DM سيلاج 40% بدل 32%)',
  labDm.ok && silageLine && silageLine.dm_pct === 40 && labDm.ration_dm_pct > plain.ration_dm_pct,
  `مادة جافة الخلطة ${n1(plain.ration_dm_pct)}% ← ${n1(labDm.ration_dm_pct)}%، والسيلاج ${silageLine ? silageLine.dm_pct : '—'}%`,
);

// ٢) جرعة البريمكس قابلة للتعديل وليست صفراً
const dose = solveRation({ ...base, fixedDoses: { 'بريمكس أملاح وفيتامينات': 1.0 } });
const premixLine = dose.ingredients.find((l) => l.name === 'بريمكس أملاح وفيتامينات');
addCheck(
  'الملح والبريمكس جرعة ثابتة قابلة للتعديل (بريمكس 1% بدل 0.5%)',
  dose.ok && premixLine && Math.abs(premixLine.pct_dm - 1) < 1e-6,
  `البريمكس في الخلطة ${premixLine ? n2(premixLine.pct_dm) : '—'}%`,
);

// ٣) الأسعار تنفع بالـ id أو بالاسم
const byId = solveRation({ ...base, prices: Object.fromEntries(ingredients.map((i) => [i.id, prices[i.name]])) });
addCheck(
  'الأسعار بالـ id أو بالاسم تعطي نفس النتيجة',
  byId.ok && Math.abs(byId.cost_per_day - plain.cost_per_day) < 1e-6,
  `${n2(byId.cost_per_day)} ج.م/يوم مقابل ${n2(plain.cost_per_day)} ج.م/يوم`,
);

// ٤) تشخيص عدم وجود الحل يسمّي القيد المتعارض
const labCp0 = Object.fromEntries(ingredients.map((i) => [i.id, { cp_pct: 0 }]));
const infeasible = solveRation({ ...base, lab: labCp0 });
addCheck(
  'عند عدم وجود حل يظهر القيد المتعارض ومقداره (CP = 0 في التحليل)',
  infeasible.status === 'infeasible' && infeasible.blockers.some((b) => b.id === 'cp_min'),
  infeasible.blockers.map((b) => `${b.label}: ${n2(b.actual)} بدل ${n2(b.limit)}`).join('، ') || 'لم يُحدد',
);

// ٥) كل حل "مثالي" لازم يعدّي كل القيود بعد التحقق
const failedChecks = ok.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => `${r.category} ${r.variant} ${c.label}`));
addCheck(
  `كل حل مثالي يعدّي كل فحوص القيود (${plain.checks.length}) بعد الحل`,
  failedChecks.length === 0,
  failedChecks.slice(0, 3).join('، ') || `${ok.length} حل × ${plain.checks.length} قيد`,
);

// ٦) الحدود في bounds.json محترمة في كل الحلول
const boundViolations = [];
for (const r of ok) {
  for (const l of r.ingredients) {
    const b = bounds[r.category][l.name];
    if (!b) continue;
    if (l.pct_dm > b.max_dm_pct + 0.01 || l.pct_dm < b.min_dm_pct - 0.01) boundViolations.push(`${r.category}/${l.name}`);
  }
}
addCheck('حدود كل خامة من bounds.json محترمة', boundViolations.length === 0, boundViolations.slice(0, 3).join('، ') || 'لا تجاوزات');

// ٦) مقارنة الخلطة التقليدية: ids من ingredients.json نفسه (مفيش خامة مخترعة)
const tradIds = traditionalIngredientIds(ingredients, undefined);
const tradNamesResolved = ingredients.filter((i) => tradIds.includes(i.id)).map((i) => i.name);
addCheck(
  'خامات المقارنة التقليدية متحلّة من ingredients.json بالاسم (مفيش خامة مخترعة)',
  tradIds.length > 0 && tradNamesResolved.every((n) => ingredients.some((i) => i.name === n)) &&
    tradNamesResolved.includes('ذرة صفراء مجروشة') && tradNamesResolved.includes('كسب صويا 44%') &&
    tradNamesResolved.includes('ردة قمح') && tradNamesResolved.includes('حجر جيري'),
  `${tradNamesResolved.length} خامة: ${tradNamesResolved.join('، ')}`,
);

// ٧) المقارنة: رقم لما يبقى فيه حل، وحالة صريحة (من غير رقم) لما مفيش
const VALID = ['ok', 'infeasible', 'missing_prices', 'no_forage', 'error'];
const tradBad = results.filter((r) => !VALID.includes(r.trad) || (r.trad === 'ok') !== Number.isFinite(r.tradCost));
const tradOkCount = results.filter((r) => r.trad === 'ok').length;
addCheck(
  `المقارنة بترجع رقم لما يبقى فيه حل وحالة صريحة لما مفيش (${results.length} حالة)`,
  tradBad.length === 0,
  tradBad.map((r) => `${r.category}/${r.variant}: ${r.trad}`).join('، ') ||
    `${tradOkCount} حالة فيها رقم، ${results.length - tradOkCount} حالة متعذرة (${results
      .filter((r) => r.trad !== 'ok')
      .map((r) => `${r.category}/${r.variant}: ${r.trad}`)
      .join('، ') || 'مفيش'})`,
);

// ٨) الخلطة الذكية مش أغلى من التقليدية (خامات التقليدية ⊆ خامات الذكية)
const worse = results.filter((r) => r.ok && Number.isFinite(r.tradCost) && r.tradCost - r.cost_per_day < -1e-6);
addCheck(
  'الخلطة الذكية مش أغلى من التقليدية في أي فئة (الوفر ≥ 0)',
  worse.length === 0,
  worse.map((r) => `${r.category}/${r.variant}: ${n2(r.tradCost - r.cost_per_day)}`).join('، ') || 'الوفر موجب في كل الحالات',
);

// ٩) سعر ناقص أو عدم وجود حل: الحالة بتتقال صريح ومفيش رقم وهمي
const pricesMissing = { ...prices };
delete pricesMissing['كسب صويا 44%'];
const cmpMissing = compareTraditionalMix({ category: 'حلاب 15 لتر', prices: pricesMissing, ingredients, requirements, bounds });
const cmpInfeasible = compareTraditionalMix({
  category: 'حلاب 15 لتر',
  prices,
  lab: labCp0,
  ingredients,
  requirements,
  bounds,
});
addCheck(
  'المقارنة بتقول «ناقص سعر» و«مفيش حل» بدل رقم وهمي',
  cmpMissing.status === 'missing_prices' && cmpMissing.cost_per_day === undefined &&
    cmpInfeasible.status === 'infeasible' && cmpInfeasible.cost_per_day === undefined,
  `${cmpMissing.status} / ${cmpInfeasible.status}`,
);

// ١٠) الخامتين الجديدتين (شعير مجروش، كسب سمسم): موجودين وبحدود في كل الفئات
const NEW_NAMES = ['شعير مجروش', 'كسب سمسم'];
const newIngs = NEW_NAMES.map((n) => ingredients.find((i) => i.name === n));
const newMissingBounds = [];
for (const req of requirements) {
  for (const i of newIngs) {
    if (!i || !bounds[req.category] || !bounds[req.category][i.name]) newMissingBounds.push(`${req.category}/${i ? i.name : '؟'}`);
  }
}
addCheck(
  'الخامتين الجديدتين موجودين في ingredients.json وبحدود في bounds.json لكل الفئات',
  newIngs.every((i) => i && i.category === 'مركز' && i.confidence === 'متوسطة') && newMissingBounds.length === 0,
  newMissingBounds.length
    ? newMissingBounds.slice(0, 3).join('، ')
    : newIngs.map((i) => `${i.name} (CP ${i.cp_pct}%، TDN ${i.tdn_pct}%، DM ${i.dm_pct}%)`).join(' · '),
);

// ١١) الإضافات اليومية: بالجرام، بتتضاف على التكلفة، ومش بتلمس حل المحرك
const addOn = computeAdditions({ yeast: { on: true, grams: 15, price: 60 }, binder: { on: true, grams: 20, price: 50 } });
const plainAgain = solveRation(base);
addCheck(
  'الإضافات اليومية بتتحسب بالجرام (15 جم × 60 ج.م/كجم = 0.90) ومش بتغيّر حل المحرك',
  Math.abs(addOn.total - 1.9) < 1e-9 && addOn.rows.length === 2 && Math.abs(plainAgain.cost_per_day - plain.cost_per_day) < 1e-9 &&
    computeAdditions(defaultAdditiveSettings()).rows.length === 0,
  `إجمالي الإضافات ${n2(addOn.total)} ج.م/يوم على تكلفة ${n2(plain.cost_per_day)} ج.م/يوم (المحرك ما اتغيرش)`,
);

// ١٢) كارت «خامات مقترحة» بيظهر بس لما فيه خامة مش مفعّلة أو مالهاش سعر
const allEnabled = Object.fromEntries(ingredients.map((i) => [i.id, true]));
const pricedAll = Object.fromEntries(ingredients.map((i) => [i.id, prices[i.name] ?? 10]));
const noSuggest = suggestIngredients({ ingredients, enabled: allEnabled, prices: pricedAll, category: 'حلاب 15 لتر' });
const withSuggest = suggestIngredients({
  ingredients,
  enabled: { ...allEnabled, [ingredients.find((i) => i.name === 'مولاس قصب').id]: false },
  prices: pricedAll,
  category: 'حلاب 15 لتر',
});
const fatOnlyDairy = suggestIngredients({
  ingredients,
  enabled: { ...allEnabled, [ingredients.find((i) => i.name === 'دهن محمي').id]: false },
  prices: pricedAll,
  category: 'تسمين تشطيب +350',
});
addCheck(
  'كارت الخامات المقترحة بيظهر بس لما فيه خامة ناقصة (ومحدود بـ3)',
  noSuggest.length === 0 && withSuggest.length === 1 && withSuggest[0].name === 'مولاس قصب' && fatOnlyDairy.length === 0,
  `بدون نقص: ${noSuggest.length} · مع نقص: ${withSuggest.map((x) => x.name).join('، ') || '—'} · الدهن المحمي مش مقترح في التسمين: ${fatOnlyDairy.length === 0 ? 'صح' : 'غلط'}`,
);

// ١٣) تحقق تحليل المعمل: القيم المستحيلة بتترفض برسالة عربية واضحة
const badLabs = [
  { tag: 'DM 120%', patch: { dm_pct: 120 } },
  { tag: 'DM 0%', patch: { dm_pct: 0 } },
  { tag: 'CP 150%', patch: { cp_pct: 150 } },
  { tag: 'NDF سالب', patch: { ndf_pct: -5 } },
  { tag: 'TDN سالب', patch: { tdn_pct: -1 } },
  { tag: 'Ca 120%', patch: { ca_pct: 120 } },
];
const badLabResults = badLabs.map(({ tag, patch }) => ({ tag, res: solveRation({ ...base, lab: { 1: patch } }) }));
const labNotRejected = badLabResults.filter(({ res }) => res.status !== 'invalid' || !/تحليل معمل/.test(res.message_ar || ''));
addCheck(
  'تحليل المعمل بيرفض القيم المستحيلة برسالة عربية واضحة (DM > 0 و≤ 100، مفيش سالب، CP ≤ 100)',
  labNotRejected.length === 0,
  labNotRejected.map(({ tag, res }) => `${tag}: ${res.status}`).join('، ') || badLabResults.map(({ tag }) => tag).join('، '),
);

// ١٤) تحليل معمل منطقي بيعدي عادي
const goodLab = solveRation({ ...base, lab: { 1: { dm_pct: 35, cp_pct: 9.5, tdn_pct: 70, ndf_pct: 44, ca_pct: 0.3, p_pct: 0.2 } } });
addCheck(
  'تحليل معمل منطقي (DM 35%، CP 9.5%، TDN 70%) بيعدي من غير رفض',
  goodLab.status === 'optimal' || goodLab.status === 'infeasible',
  `الحالة: ${goodLab.status}`,
);

// ١٥) جرعة الملح والبريمكس ليها حد منطقي
const saltBad = solveRation({ ...base, fixedDoses: { 'ملح طعام': 5 } });
const premixBad = solveRation({ ...base, fixedDoses: { 'بريمكس أملاح وفيتامينات': 10 } });
const premixGood = solveRation({ ...base, fixedDoses: { 'بريمكس أملاح وفيتامينات': 1 } });
addCheck(
  'جرعة الملح والبريمكس خارج حدود الإدخال التقنية بتترفض، والجرعة داخل الحد بتعدي',
  saltBad.status === 'invalid' && premixBad.status === 'invalid' && premixGood.ok,
  `ملح 5%: ${saltBad.status} · بريمكس 10%: ${premixBad.status} · بريمكس 1%: ${premixGood.status}`,
);

// ١٦) نسبة Ca:P المعروضة متوافقة مع Ca وP اللي اتقسمت فعلًا
const ratioBad = ok.filter((r) => {
  const n = r.nutrients;
  if (!(n.p_pct > 1e-9)) return false;
  const fromStored = n.ca_pct / n.p_pct;
  return Math.abs(fromStored - n.ca_p_ratio) > 0.002;
});
const ratioGap2dp = ok.reduce((max, r) => {
  const n = r.nutrients;
  if (!(n.p_pct > 1e-9)) return max;
  const shown = Number(n.ca_pct.toFixed(2)) / Number(n.p_pct.toFixed(2));
  return Math.max(max, Math.abs(shown - n.ca_p_ratio));
}, 0);
addCheck(
  'نسبة Ca:P المعروضة = Ca ÷ P بنفس دقة القيم المعروضة (فرق ≤ 0.002)',
  ratioBad.length === 0,
  ratioBad.length
    ? ratioBad.slice(0, 3).map((r) => `${r.category}: ${n2(r.nutrients.ca_p_ratio)}`).join('، ')
    : `${ok.length} حل متوافق · أقصى فرق لو اتقسمت القيم المعروضة بخانتين ${ratioGap2dp.toFixed(3)} (عشان كده القسمة بتتعرض بـ٤ خانات)`,
);

// ١٧) الحد الأقصى لنسبة Ca:P (2.5) مطبق فعلياً في كل الحلول
const ratioOver = ok.filter((r) => r.nutrients.ca_p_ratio > 2.5 + 1e-6);
addCheck(
  'كل الحلول نسبة Ca:P فيها ≤ 2.5 (الحد الأقصى الجديد)',
  ratioOver.length === 0,
  ratioOver.map((r) => `${r.category}/${r.variant}: ${n2(r.nutrients.ca_p_ratio)}`).join('، ') ||
    `أقصى نسبة في ${ok.length} حل: ${n2(Math.max(...ok.map((r) => r.nutrients.ca_p_ratio)))}`,
);

// ١٨) حدود علائق اللبن الجديدة (NDF أقصى 36/34/33، النشا أدنى 18/20/22، Ca أقصى 0.80/0.80/0.85)
const DAIRY = {
  'حلاب 15 لتر': { ndf: 36, starch: 18, ca: 0.8 },
  'حلاب 25 لتر': { ndf: 34, starch: 20, ca: 0.8 },
  'حلاب 35 لتر': { ndf: 33, starch: 22, ca: 0.85 },
};
const dairyRuns = ok.filter((r) => DAIRY[r.category]);
const dairyBad = dairyRuns.filter((r) => {
  const d = DAIRY[r.category];
  const n = r.nutrients;
  return n.ndf_pct > d.ndf + 0.01 || n.starch_pct < d.starch - 0.01 || n.ca_pct > d.ca + 0.001;
});
addCheck(
  'علائق اللبن محترمة الحدود الجديدة (NDF أقصى 36/34/33، النشا أدنى 18/20/22، Ca أقصى 0.80/0.80/0.85)',
  dairyRuns.length === 6 && dairyBad.length === 0,
  dairyBad.map((r) => `${r.category}/${r.variant}`).join('، ') ||
    dairyRuns
      .map((r) => `${r.category}${r.variant === 'بدون سيلاج' ? '/بدون' : ''}: NDF ${n1(r.nutrients.ndf_pct)} · نشا ${n1(r.nutrients.starch_pct)} · Ca ${n2(r.nutrients.ca_pct)}`)
      .join(' | '),
);

// ١٩) الحد الأدنى العملي: مفيش خامة (خشن/مركز، مش جرعة ثابتة) بين 0 و1% من غير ما تتحسب
const PRACTICAL = 1;
const hiddenSmall = [];
for (const r of ok) {
  const listed = new Set((r.practical_minimum?.small || []).map((s) => s.name));
  for (const l of r.ingredients) {
    if (l.fixed_dose || l.category === 'إضافة') continue;
    if (l.pct_dm > 1e-6 && l.pct_dm < PRACTICAL - 1e-9 && !listed.has(l.name)) {
      hiddenSmall.push(`${r.category}/${r.variant}: ${l.name} ${n2(l.pct_dm)}%`);
    }
  }
}
addCheck(
  'مفيش خامة أقل من 1% من المادة الجافة من غير ما تظهر للمستخدم (حد أدنى عملي أو تنبيه)',
  hiddenSmall.length === 0,
  hiddenSmall.slice(0, 3).join('، ') ||
    `التطبيق: ${ok.filter((r) => r.practical_minimum?.applied?.length).map((r) => `${r.category}/${r.variant}: ${r.practical_minimum.applied.join('+')} (+${n2(r.practical_minimum.cost_increase)})`).join(' | ') || 'مفيش'} · تنبيهات: ${ok.filter((r) => r.practical_minimum?.small?.length).length}`,
);

// ٢٠) البيكربونات اختيارية في كل الفئات (الحد الأدنى 0) وحد أقصى Ca:P موجود في كل الفئات
const bicarbNotZero = Object.entries(bounds).filter(([, b]) => (b['بيكربونات صوديوم']?.min_dm_pct ?? 0) !== 0).map(([c]) => c);
const missingCapMax = requirements.filter((r) => !Number.isFinite(Number(r.ca_p_max_ratio)) || Number(r.ca_p_max_ratio) !== 2.5).map((r) => r.category);
addCheck(
  'البيكربونات حد أدنى 0 في كل الفئات، وca_p_max_ratio = 2.5 موجود في كل الفئات',
  bicarbNotZero.length === 0 && missingCapMax.length === 0,
  `بيكربونات: ${bicarbNotZero.length === 0 ? 'صفر في 11 فئة' : bicarbNotZero.join('، ')} · ca_p_max_ratio: ${missingCapMax.length === 0 ? '2.5 في 11 فئة' : missingCapMax.join('، ')}`,
);

// ٢١) سقوف الخامات الثانوية (DDGS / رجيع الكون / منتجات القطن) مطبقة في كل الحلول
const CAPS = {
  'حلاب 15 لتر': { ddgs: 12, rice: 8, cotton: 12 },
  'حلاب 25 لتر': { ddgs: 12, rice: 8, cotton: 12 },
  'حلاب 35 لتر': { ddgs: 12, rice: 8, cotton: 12 },
  'جاموس حلاب': { ddgs: 12, rice: 8, cotton: 12 },
  'جاف (أكثر من 3 أسابيع)': { ddgs: 8, rice: 10, cotton: 15 },
  'انتظار ولادة': { ddgs: 8, rice: 5, cotton: 15 },
  'عجلات إحلال': { ddgs: 15, rice: 10, cotton: 15 },
  'تسمين بداية 150-250': { ddgs: 12, rice: 5, cotton: 8 },
  'تسمين نمو 250-350': { ddgs: 12, rice: 10, cotton: 15 },
  'تسمين تشطيب +350': { ddgs: 12, rice: 10, cotton: 12 },
  'تسمين عجول جاموس': { ddgs: 12, rice: 10, cotton: 15 },
};
const capBad = [];
const capDataBad = [];
for (const [cat, cap] of Object.entries(CAPS)) {
  const b = bounds[cat];
  const reqCat = requirements.find((r) => r.category === cat);
  if (b['DDGS ذرة'].max_dm_pct !== cap.ddgs) capDataBad.push(`${cat}/DDGS ${b['DDGS ذرة'].max_dm_pct}≠${cap.ddgs}`);
  if (b['رجيع الكون'].max_dm_pct !== cap.rice) capDataBad.push(`${cat}/رجيع ${b['رجيع الكون'].max_dm_pct}≠${cap.rice}`);
  if ((reqCat.cotton_max_pct ?? 15) !== cap.cotton) capDataBad.push(`${cat}/قطن ${reqCat.cotton_max_pct ?? 15}≠${cap.cotton}`);
}
for (const r of ok) {
  const cap = CAPS[r.category];
  if (!cap) continue;
  const ddgs = r.ingredients.find((l) => l.name === 'DDGS ذرة');
  const rice = r.ingredients.find((l) => l.name === 'رجيع الكون');
  const cotton = r.ingredients.filter((l) => [13, 14, 15].includes(l.id)).reduce((s2, l) => s2 + l.pct_dm, 0);
  if (ddgs && ddgs.pct_dm > cap.ddgs + 0.01) capBad.push(`${r.category}/${r.variant}: DDGS ${n2(ddgs.pct_dm)}%`);
  if (rice && rice.pct_dm > cap.rice + 0.01) capBad.push(`${r.category}/${r.variant}: رجيع ${n2(rice.pct_dm)}%`);
  if (cotton > cap.cotton + 0.01) capBad.push(`${r.category}/${r.variant}: قطن ${n2(cotton)}%`);
}
addCheck(
  'سقوف الخامات الثانوية (DDGS 12/8، رجيع الكون 8/10/5، منتجات القطن 12/8) مطبقة في البيانات وفي كل الحلول',
  capBad.length === 0 && capDataBad.length === 0,
  capBad.concat(capDataBad).slice(0, 4).join('، ') ||
    `أعلى استخدام: DDGS ${n1(Math.max(...ok.map((r) => (r.ingredients.find((l) => l.name === 'DDGS ذرة') || { pct_dm: 0 }).pct_dm)))}% · رجيع الكون ${n1(Math.max(...ok.map((r) => (r.ingredients.find((l) => l.name === 'رجيع الكون') || { pct_dm: 0 }).pct_dm)))}% · قطن ${n1(Math.max(...ok.map((r) => r.ingredients.filter((l) => [13, 14, 15].includes(l.id)).reduce((s2, l) => s2 + l.pct_dm, 0))))}%`,
);

console.log(line());

// ── حفظ النتائج كاملة ────────────────────────────────────────────────────────

fs.writeFileSync(path.join(here, 'test-results.json'), JSON.stringify({ runs: results, checks }, null, 2), 'utf8');
console.log(`  النتائج الكاملة: scripts/test-results.json (${results.length} نتيجة + ${checks.length} فحص)`);

const failed = checks.filter((c) => !c.pass);
if (hardFailures > 0 || failed.length > 0) {
  console.error(`\n✗ ${hardFailures} حل ظهر "مثالي" لكن فيه قيد خارج الحد بعد التحقق، و${failed.length} فحص فشل.`);
  process.exit(1);
}
console.log('  ✓ كل الفحوص نجحت.');
