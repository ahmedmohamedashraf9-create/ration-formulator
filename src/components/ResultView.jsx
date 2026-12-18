import { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  CircleAlert,
  Coins,
  History,
  Info,
  Lightbulb,
  Milk,
  Printer,
  Scale,
  Share2,
  ShoppingBasket,
  BookmarkPlus,
  Sparkles,
  Stethoscope,
  TriangleAlert,
  Wallet,
  Wheat,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Notice, RangeMeter, SectionHeading, ShareBar, Stat, Td, Th } from './ui.jsx';
import { egp, n0, n1, n2, n3, pct, todayAr } from '../lib/format.js';

const NUTRIENT_ROWS = (req, nut) => [
  { label: 'البروتين الخام CP', unit: '%', actual: nut.cp_pct, min: req.cp_min_pct, max: req.cp_max_pct },
  { label: 'الطاقة TDN (مكافئ طاقة)', unit: '%', actual: nut.tdn_pct, min: req.tdn_min_pct },
  { label: 'الألياف NDF', unit: '%', actual: nut.ndf_pct, min: req.ndf_min_pct, max: req.ndf_max_pct },
  {
    label: 'peNDF (ألياف فعالة فيزيائياً)',
    unit: '%',
    actual: nut.pendf_pct,
    note: 'محسوبة من NDF × PEF — لا يوجد لها حد في بياناتك',
  },
  { label: 'النشا', unit: '%', actual: nut.starch_pct, min: req.starch_min_pct, max: req.starch_max_pct },
  { label: 'الدهن الخام EE', unit: '%', actual: nut.ee_pct, max: req.ee_max_pct },
  { label: 'الكالسيوم Ca', unit: '%', actual: nut.ca_pct, min: req.ca_min_pct, max: req.ca_max_pct, digits: 2 },
  { label: 'الفوسفور P', unit: '%', actual: nut.p_pct, min: req.p_min_pct, digits: 2 },
  {
    label: 'نسبة Ca:P',
    unit: 'نسبة',
    actual: nut.ca_p_ratio,
    min: req.ca_p_min_ratio,
    max: req.ca_p_max_ratio,
    digits: 2,
    // القسمة التي تنتج النسبة، بنفس دقة القيم المخزنة — لتتفق الأرقام المعروضة مع الحكم
    sub: `${trimNum(nut.ca_pct)} ÷ ${trimNum(nut.p_pct)}`,
  },
];

const OTHER_CHECK_IDS = ['sum100', 'forage_min', 'forage_max', 'forage_ndf_min', 'cotton_max', 'ration_dm_min'];

// وقت آخر نتيجة محفوظة في المتصفح: تاريخ ووقت بأرقام لاتينية وبفاصل واحد،
// حتى لا يختلط اتجاه النص (ص/م) مع اتجاه التاريخ داخل السطر العربي.
function savedAtAr(iso) {
  try {
    const d = new Date(iso);
    const date = d.toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' });
    const time = d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${date} · ${time}`;
  } catch {
    return '—';
  }
}

// رقم بدقة حتى ٤ خانات عشرية دون أصفار زائدة (للقسمة التي تنتج نسبة Ca:P)
function trimNum(v, max = 4) {
  if (!Number.isFinite(Number(v))) return '—';
  const s = Number(v).toFixed(max).replace(/0+$/, '').replace(/\.$/, '');
  return s === '' || s === '-' ? '0' : s;
}

export default function ResultView({
  result,
  comparison,
  additions,
  suggestions,
  binderRecommended,
  binderOn,
  farmName,
  setFarmName,
  currentCost,
  setCurrentCost,
  herdSize,
  setHerdSize,
  milkLiters,
  setMilkLiters,
  savedAt,
  onClearSaved,
  onBack,
  onPrint,
  onConsult,
  onSaveRation,
  reportMeta,
  setReportMeta,
  onClearReportMeta,
}) {
  const req = result.requirements;
  const ok = result.ok;
  const nut = result.nutrients || {};

  // الإضافات اليومية (خميرة حية / مادة رابطة): تُضاف إلى التكلفة، ولا تدخل في معادلة أقل تكلفة
  const addOns = additions || { rows: [], total: 0, grams_total: 0, missing_prices: [], has_any: false, has_cost: false };
  const addOnTotal = addOns.total || 0;
  const mixCost = result.cost_per_day;
  const totalCost = ok ? mixCost + addOnTotal : mixCost;

  // المقارنة التلقائية بالخلطة التقليدية (نفس المحرك على خامات محدودة)
  // تُحسب الإضافات على الخلطتين بالقيمة نفسها، فيبقى الوفر فرق المحرك.
  const trad = comparison || null;
  const tradOk = ok && trad?.status === 'ok';
  const tradCost = tradOk ? trad.cost_per_day + addOnTotal : null;
  const tradSaving = tradOk ? tradCost - totalCost : null;
  const tradMonthly = tradSaving !== null ? tradSaving * 30 : null;
  const tradPct = tradOk && tradCost > 0 ? (tradSaving / tradCost) * 100 : null;
  const tradReason =
    trad?.status === 'missing_prices'
      ? trad.message_ar
      : trad?.status === 'no_forage'
        ? trad.message_ar
        : trad?.status === 'infeasible'
          ? 'لم يجد المحرك حلاً للخلطة التقليدية بنفس الاحتياجات والحدود وخاماتها المحدودة، فلا نعرض رقماً تقديرياً.'
          : trad?.status === 'error'
            ? 'حدث خطأ في حساب الخلطة التقليدية.'
            : 'المقارنة التلقائية غير متاحة.';

  // المقارنة اليدوية: يكتب المربي تكلفة خلقته هو (اختيارية)
  const current = Number(currentCost);
  const hasCurrent = Number.isFinite(current) && current > 0;
  const dailySaving = hasCurrent && ok ? current - totalCost : null;
  const monthlySaving = dailySaving !== null ? dailySaving * 30 : null;
  const savingPct = hasCurrent && ok && current > 0 ? (dailySaving / current) * 100 : null;

  // اقتصاديات القطيع وتكلفة اللتر (اختيارية): تُحسب من تكلفة الرأس/يوم نفسها أعلاه
  const heads = Number(herdSize);
  const hasHeads = Number.isFinite(heads) && heads > 0;
  const herdDaily = ok && hasHeads ? totalCost * heads : null;
  const herdMonthly = herdDaily !== null ? herdDaily * 30 : null;
  const liters = Number(milkLiters);
  const hasLiters = Number.isFinite(liters) && liters > 0;
  const costPerLiter = ok && hasLiters ? totalCost / liters : null;
  // اقتراح إنتاج اللبن من اسم الفئة (حلاب ٢٥ لتر → 25)
  const milkHint = (String(result.category || '').match(/(\d+)\s*لتر/) || [])[1] || '';

  const [metaOpen, setMetaOpen] = useState(false);

  // ── ملخص الخلطة للمشاركة عبر واتساب (بدون رقم محدد) ──
  const shareSummary = () => {
    const asFedTotal = result.as_fed_total_kg + addOns.grams_total / 1000;
    const lines = ['ملخص العليقة — علفة رابح', `الفئة: ${result.category}`];
    const meta = reportMeta || {};
    if (meta.farm?.trim()) lines.push(`المزرعة / العميل: ${meta.farm.trim()}`);
    if (meta.vet?.trim()) lines.push(`الطبيب البيطري / المشرف: ${meta.vet.trim()}`);
    if (meta.gov?.trim()) lines.push(`المحافظة: ${meta.gov.trim()}`);
    lines.push('');
    lines.push(`التكلفة اليومية: ${n2(totalCost)} ج.م/رأس/يوم`);
    lines.push(`الكمية الطازجة: ${n2(asFedTotal)} كجم/رأس/يوم`);
    lines.push(`نسبة المادة الجافة: ${n1(result.ration_dm_pct)}%`);
    if (tradOk && tradSaving !== null) {
      const pctTxt = tradPct !== null ? ` (${pct(Math.abs(tradPct))})` : '';
      lines.push(`الوفر مقابل الخلطة التقليدية: ${n2(Math.abs(tradSaving))} ج.م/يوم · ${n2(Math.abs(tradMonthly))} ج.م/شهر${pctTxt}`);
    }
    const used = (result.ingredients || [])
      .filter((l) => Number(l.as_fed_kg) > 0)
      .sort((a, b) => b.as_fed_kg - a.as_fed_kg)
      .slice(0, 10);
    if (used.length) {
      lines.push('');
      lines.push('أهم الخامات (كجم/رأس/يوم):');
      for (const l of used) lines.push(`• ${l.name}: ${n2(l.as_fed_kg)}`);
    }
    lines.push('');
    lines.push('حُسبت عبر علفة رابح: https://ration-formulator.vercel.app');
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="print-page animate-rise">
      {/* ══ أدوات الشاشة ══ */}
      <div className="no-print mb-4 flex flex-col gap-3 rounded-card border border-line bg-surface p-3.5 shadow-soft sm:flex-row sm:flex-wrap sm:items-end sm:p-4">
        <Button variant="secondary" icon={ArrowRight} onClick={onBack} className="shrink-0">
          تعديل المدخلات
        </Button>

        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[22px] font-extrabold leading-tight text-forest sm:text-[26px]">نتيجة التركيبة</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="gold">{result.category}</Badge>
            <Badge tone="neutral">{n1(req.dmi_kg_day)} كجم مادة جافة/يوم</Badge>
            {ok ? <Badge tone="brand" icon={BadgeCheck}>حل محقق</Badge> : <Badge tone="danger" icon={CircleAlert}>لا يوجد حل</Badge>}
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon={Share2} onClick={shareSummary} className="shrink-0">
            مشاركة الملخص
          </Button>
          {onSaveRation ? (
            <Button variant="soft" icon={BookmarkPlus} onClick={onSaveRation} className="shrink-0">
              حفظ الخلطة
            </Button>
          ) : null}
          <Button icon={Printer} onClick={onPrint} className="shrink-0">
            طباعة / حفظ PDF
          </Button>
        </div>
      </div>

      {/* ══ بيانات ترويسة التقرير (اختياري) ══ */}
      <div className="no-print mb-4 rounded-ctl border border-line bg-surface">
        <button
          type="button"
          onClick={() => setMetaOpen((v) => !v)}
          aria-expanded={metaOpen}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start"
        >
          <span className="text-[12.5px] font-bold text-forest">بيانات ترويسة التقرير (اختياري)</span>
          <ChevronDown
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className={`shrink-0 text-ink-soft transition-transform ${metaOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {metaOpen ? (
          <div className="grid gap-2.5 border-t border-line-soft px-3.5 py-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-ink-soft">اسم المزرعة أو العميل</span>
              <input
                type="text"
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder="مثال: مزرعة النيل"
                className="input h-10 w-full text-[13px]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-ink-soft">الطبيب البيطري / المشرف</span>
              <input
                type="text"
                value={reportMeta?.vet ?? ''}
                onChange={(e) => setReportMeta?.({ ...reportMeta, vet: e.target.value })}
                placeholder="مثال: د. أحمد سمير"
                className="input h-10 w-full text-[13px]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-ink-soft">المحافظة (اختياري)</span>
              <select
                value={reportMeta?.gov ?? ''}
                onChange={(e) => setReportMeta?.({ ...reportMeta, gov: e.target.value })}
                className="input h-10 w-full text-[13px]"
              >
                <option value="">بدون تحديد</option>
                {(reportMeta?.governorates || []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-3">
              <Button variant="secondary" size="sm" onClick={onClearReportMeta}>
                مسح بيانات الترويسة
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {savedAt ? (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-ctl border border-line bg-muted px-3.5 py-2.5 text-[12px] text-ink-soft">
          <span className="flex items-start gap-2">
            <History size={14} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>
              هذه آخر نتيجة محفوظة على جهازك من <span className="num font-semibold text-ink">{savedAtAr(savedAt)}</span> — تعود
              تلقائياً بعد إعادة تحميل الصفحة دون استهلاك تجربة جديدة.
            </span>
          </span>
          <Button variant="secondary" size="sm" icon={X} onClick={onClearSaved}>
            مسح النتيجة المحفوظة
          </Button>
        </div>
      ) : null}

      {/* ══ ترويسة الطباعة ══ */}
      <div className="print-only mb-4 border-b border-black/30 pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <img src="/logo-print.png" alt="شعار علفة رابح" className="h-[20mm] w-[20mm] shrink-0 object-contain" />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold">علفة رابح | Alfet Rabeh</h1>
              <p className="text-[10pt] font-semibold">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
              <p className="mt-1 text-[11pt]">
                تقرير تركيبة — الفئة: <strong>{result.category}</strong> · المادة الجافة المأكولة: {req.dmi_kg_day} كجم/يوم
              </p>
              {farmName?.trim() ? <p className="text-[11pt]">المزرعة / العميل: {farmName.trim()}</p> : null}
              {reportMeta?.vet?.trim() ? <p className="text-[11pt]">الطبيب البيطري / المشرف: {reportMeta.vet.trim()}</p> : null}
              {reportMeta?.gov?.trim() ? <p className="text-[11pt]">المحافظة: {reportMeta.gov.trim()}</p> : null}
            </div>
          </div>
          <div className="shrink-0 text-left text-[10pt]">
            <p>{todayAr()}</p>
            <p className="mt-1">التكلفة: {ok ? egp(totalCost) + ' / رأس / يوم' : 'لا يوجد حل'}</p>
          </div>
        </div>
        {tradOk ? (
          <p className="mt-1.5 border-t border-black/15 pt-1.5 text-[10.5pt] font-semibold">
            الوفر مقابل الخلطة التقليدية: {n2(Math.abs(tradSaving))} ج.م للرأس في اليوم ({n2(Math.abs(tradMonthly))} ج.م/شهر) — التقليدية{' '}
            {n2(tradCost)} والذكية {n2(totalCost)} ج.م/يوم.
          </p>
        ) : null}
        {hasHeads || hasLiters ? (
          <p className="mt-1.5 border-t border-black/15 pt-1.5 text-[10.5pt]">
            {hasHeads ? `القطيع: ${n0(heads)} رأس — ${n2(herdDaily)} ج.م/يوم (${n2(herdMonthly)} ج.م/شهر). ` : ''}
            {hasLiters ? `تكلفة لتر اللبن: ${n2(costPerLiter)} ج.م على إنتاج ${n0(liters)} لتر/يوم.` : ''}
          </p>
        ) : null}
        <p className="mt-1.5 border-t border-black/15 pt-1 text-[9.5pt] text-black/70">
          تم الحساب عبر منصة علفة رابح — الإشراف العلمي للمنصة: د. سماح رابح
        </p>
      </div>

      {!ok ? (
        <Card className="overflow-hidden">
          <SectionHeading icon={CircleAlert} title="لا يوجد حل بهذه الخامات والأسعار" hint="المحرك لا يخفف أي حد تلقائياً — هذه هي القيود التي تعارضت." />
          <div className="px-4 py-4 sm:px-5">
            <Notice tone="danger" title="رسالة المحرك">
              {result.message_ar}
            </Notice>

            {result.blockers?.length ? (
              <div className="mt-4 overflow-x-auto rounded-ctl border border-line">
                <table className="w-full border-collapse">
                  <thead className="bg-muted">
                    <tr>
                      <Th>القيد المتعارض</Th>
                      <Th className="text-center">المطلوب</Th>
                      <Th className="text-center">أقصى ما أمكن</Th>
                      <Th className="text-center">الفرق</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.blockers.map((b) => (
                      <tr key={b.id} className="border-t border-line-soft">
                        <Td className="font-semibold">{b.label}</Td>
                        <Td className="num text-center">
                          {b.cmp === 'ge' ? '≥' : '≤'} {n2(b.limit)} {b.unit}
                        </Td>
                        <Td className="num text-center">{n2(b.actual)}</Td>
                        <Td className="num text-center font-bold text-err">{n2(b.violation)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {result.participating_bounds?.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] font-semibold text-ink-soft">حدود مشاركة في التعارض:</span>
                {result.participating_bounds.map((b) => (
                  <Badge key={b.id} tone="warn">
                    {b.label} {b.cmp === 'ge' ? '≥' : '≤'} {b.limit}%
                  </Badge>
                ))}
              </div>
            ) : null}

            <ul className="mt-4 space-y-2 text-[13px] leading-relaxed text-ink-soft">
              <li className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-agri" aria-hidden="true" />
                فعّل خامة إضافية تغطي الناقص (مثلاً كسب صويا للبروتين، أو ذرة للطاقة).
              </li>
              <li className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-agri" aria-hidden="true" />
                راجع حدود الخامة الواقفة على الحد الأقصى في بياناتك.
              </li>
              <li className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-agri" aria-hidden="true" />
                إذا كانت المشكلة في مادة جافة الخلطة، فقلّل الخامات المبتلة (سيلاج/برسيم أخضر).
              </li>
            </ul>
          </div>
        </Card>
      ) : (
        <>
          {/* ══ كروت الملخص ══ */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Stat
              label="تكلفة الرأس في اليوم"
              value={n2(totalCost)}
              unit="ج.م"
              tone="primary"
              icon={Wallet}
              hint={
                addOns.has_cost
                  ? `العليقة ${n2(mixCost)} + الإضافات ${n2(addOnTotal)} ج.م`
                  : `${n2(result.cost_per_kg_dm)} ج.م لكل كجم مادة جافة`
              }
            />
            <Stat
              label="الوزن الطازج في اليوم"
              value={n2(result.as_fed_total_kg + addOns.grams_total / 1000)}
              unit="كجم"
              icon={Scale}
              hint={`مادة جافة الخلطة ${pct(result.ration_dm_pct)}${addOns.has_any ? ` · منها ${n0(addOns.grams_total)} جم إضافات` : ''}`}
            />
            <Stat
              label="تكلفة الطن الطازج"
              value={n0(result.cost_per_ton_as_fed)}
              unit="ج.م"
              icon={ShoppingBasket}
              hint={addOns.has_any ? 'لكل 1000 كجم من الخلطة الطازجة (بدون الإضافات)' : 'لكل 1000 كجم من الخلطة الطازجة'}
            />
            <Stat
              label="الوفر مقابل الخلطة التقليدية"
              value={tradSaving !== null ? n2(tradSaving) : '—'}
              unit={tradSaving !== null ? 'ج.م/يوم' : ''}
              tone={tradSaving !== null && tradSaving > 0 ? 'brand' : 'default'}
              icon={Coins}
              hint={
                tradSaving !== null
                  ? tradSaving >= 0
                    ? `يعني ${n2(tradMonthly)} ج.م/شهر للرأس (الخلطة الذكية أرخص من التقليدية)${tradPct !== null ? ` · ${pct(tradPct)}` : ''}`
                    : `الخلطة الذكية أغلى من التقليدية بـ ${n2(Math.abs(tradMonthly))} ج.م/شهر للرأس`
                  : 'المقارنة التلقائية تحتاج أسعاراً وحلاً للخلطة التقليدية'
              }
            />
          </div>

          {binderRecommended && !binderOn ? (
            <Notice tone="warn" title="توصية تلقائية: مادة رابطة للسموم الفطرية" className="mt-3">
              الخلطة فيها ذرة صفراء مجروشة أو سيلاج ذرة أو DDGS — هذه خامات معرّضة للسموم الفطرية. يُنصح بمادة رابطة 20 جم/رأس/يوم؛
              فعّلها من قسم «إضافات رفع التحويل وحماية القطيع» لتُضاف إلى التكلفة اليومية.
            </Notice>
          ) : null}

          {result.practical_minimum?.applied?.length ? (
            <Notice tone="brand" title="الحد الأدنى العملي للخامات" className="mt-3">
              {result.practical_minimum.applied.join('، ')} كانت أقل من {pct(result.practical_minimum.threshold_pct)} من المادة الجافة، فرُفعت
              إلى {pct(result.practical_minimum.threshold_pct)} لتكون عملية في الخلط (الزيادة في التكلفة {n2(result.practical_minimum.cost_increase)}{' '}
              ج.م/يوم).
            </Notice>
          ) : null}

          {result.practical_minimum?.small?.length ? (
            <Notice tone="warn" title="خامات بنسبة صغيرة (أقل من 1%)" className="mt-3">
              {result.practical_minimum.small.map((s) => `${s.name} (${pct(s.pct_dm, 2)})`).join('، ')} — كميات صغيرة غير عملية في الخلط اليومي،
              ولا يمكن رفعها دون زيادة التكلفة. راجع الخامة أو فعّل بديلاً أرخص.
            </Notice>
          ) : null}

          {/* ══ دعوة للاستشارة (لا تُطبع) ══ */}
          {onConsult ? (
            <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-ctl border border-agri-line bg-agri-soft px-3.5 py-3">
              <p className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold leading-relaxed text-forest">
                <Stethoscope size={16} strokeWidth={1.9} aria-hidden="true" className="shrink-0" />
                <span>
                  تحتاج مراجعة هذه الخلطة أو برنامج متكامل لقطيعك؟ اطلب استشارة بيطرية
                </span>
              </p>
              <Button variant="primary" size="sm" iconEnd={ArrowRight} onClick={onConsult} className="shrink-0">
                الاستشارات والخدمات البيطرية
              </Button>
            </div>
          ) : null}

          {/* ══ الخلطة النهائية ══ */}
          <Card className="mt-4 overflow-hidden">
            <SectionHeading
              icon={Wheat}
              title="الخلطة النهائية"
              hint={`${result.ingredients.length} خامة · نسبة كل خامة من المادة الجافة، والكمية الطازجة للرأس، ولكل طن خلطة`}
              aside={<Badge tone="brand">{egp(totalCost)} / رأس / يوم</Badge>}
            />
            <div className="no-print border-b border-line-soft px-4 py-3.5 sm:px-5">
              <p className="mb-2.5 text-[12px] font-semibold text-ink-soft">توزيع نسب الخامات في المادة الجافة</p>
              <ShareBar items={result.ingredients.map((l) => ({ key: l.id, name: l.name, value: l.pct_dm }))} />
            </div>
            <div className="overflow-x-auto overscroll-x-contain pb-1 [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[560px] border-collapse">
                <thead className="bg-muted">
                  <tr>
                    <Th>الخامة</Th>
                    <Th className="text-center">% من المادة الجافة</Th>
                    <Th className="text-center">كجم/رأس/يوم (طازج)</Th>
                    <Th className="whitespace-nowrap text-center">كجم لكل 1000 كجم طازج</Th>
                    <Th className="text-center">التكلفة ج.م/رأس/يوم</Th>
                  </tr>
                </thead>
                <tbody>
                  {result.ingredients.map((l) => (
                    <tr key={l.id} className="border-t border-line-soft transition-colors hover:bg-muted/60">
                      <Td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{l.name}</span>
                          {l.fixed_dose ? <Badge>جرعة ثابتة</Badge> : null}
                          {l.lab_overridden?.length ? <Badge tone="brand">تحليل معمل</Badge> : null}
                        </div>
                      </Td>
                      <Td className="num text-center">{n2(l.pct_dm)}</Td>
                      <Td className="num text-center font-semibold">{n2(l.as_fed_kg)}</Td>
                      <Td className="num text-center">{n2((l.as_fed_kg / result.as_fed_total_kg) * 1000)}</Td>
                      <Td className="num text-center">{n2(l.cost)}</Td>
                    </tr>
                  ))}
                  {addOns.rows.map((r) => (
                    <tr key={`addon-${r.key}`} className="border-t border-line-soft bg-muted/50">
                      <Td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{r.label || r.name}</span>
                          <Badge tone="brand">إضافة يومية</Badge>
                          {r.grams ? <span className="num text-[11.5px] text-ink-soft">{n0(r.grams)} جم/رأس/يوم</span> : null}
                        </div>
                      </Td>
                      <Td className="num text-center text-ink-soft">—</Td>
                      <Td className="num text-center font-semibold">{r.grams ? n3(r.grams / 1000) : '—'}</Td>
                      <Td className="num text-center text-ink-soft">—</Td>
                      <Td className="num text-center">{r.cost !== null ? n2(r.cost) : '—'}</Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-line bg-muted font-bold">
                    <Td>الإجمالي</Td>
                    <Td className="num text-center">100.00</Td>
                    <Td className="num text-center">{n2(result.as_fed_total_kg + addOns.grams_total / 1000)}</Td>
                    <Td className="num text-center">1000</Td>
                    <Td className="num text-center text-forest">{n2(totalCost)}</Td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {addOns.has_any ? (
              <p className="border-t border-line-soft px-4 py-2.5 text-[11.5px] leading-relaxed text-ink-soft">
                الإضافات بالجرام للرأس في اليوم وتُضاف إلى التكلفة بعد الحل ({n2(addOnTotal)} ج.م/يوم) — ولا تدخل في نسبة المادة الجافة ولا
                في قيود المحرك.
                {addOns.missing_prices.length ? ` مفعّلة بلا سعر فلا تُحسب: ${addOns.missing_prices.join('، ')}.` : ''}
              </p>
            ) : null}
            <p className="no-print border-t border-line-soft px-4 py-2.5 text-[11.5px] text-ink-soft sm:hidden">
              اسحب الجدول أفقياً لعرض باقي الأعمدة (عمود التكلفة في آخره).
            </p>
          </Card>

          {/* ══ التحليل الغذائي ══ */}
          <Card className="mt-4 overflow-hidden">
            <SectionHeading
              icon={Info}
              title="التحليل الغذائي — المحقق مقابل المطلوب"
              hint="كل القيم على أساس المادة الجافة. الشريط يوضح موقع القيمة المحققة داخل النطاق المطلوب."
              aside={
                <div className="flex items-center gap-1.5">
                  <Badge tone="brand" icon={Check}>
                    داخل الحد
                  </Badge>
                  <Badge tone="danger" icon={X}>
                    خارج الحد
                  </Badge>
                </div>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse sm:min-w-[560px]">
                <thead className="bg-muted">
                  <tr>
                    <Th>العنصر</Th>
                    <Th className="text-center">المطلوب</Th>
                    <Th className="text-center">المحقق</Th>
                    <Th className="no-print w-[24%]">النطاق</Th>
                    <Th className="text-center">الحالة</Th>
                  </tr>
                </thead>
                <tbody>
                  {NUTRIENT_ROWS(req, nut).map((row) => {
                    const digits = row.digits ?? 1;
                    const fmt = digits === 2 ? n2 : n1;
                    const hasLimit = row.min !== undefined || row.max !== undefined;
                    const okRow =
                      !hasLimit ||
                      ((row.min === undefined || row.actual >= row.min - 0.01) && (row.max === undefined || row.actual <= row.max + 0.01));
                    return (
                      <tr key={row.label} className="border-t border-line-soft transition-colors hover:bg-muted/60">
                        <Td>
                          <span className="font-semibold">{row.label}</span>
                          {row.note ? <span className="mt-0.5 block text-[11px] text-ink-soft">{row.note}</span> : null}
                        </Td>
                        <Td className="text-center text-ink-soft">
                          <span dir="ltr" className="num inline-block whitespace-nowrap">
                            {row.min !== undefined && row.max !== undefined
                              ? `${fmt(row.min)} – ${fmt(row.max)}`
                              : row.min !== undefined
                                ? `≥ ${fmt(row.min)}`
                                : row.max !== undefined
                                  ? `≤ ${fmt(row.max)}`
                                  : '—'}
                          </span>
                        </Td>
                        <Td className="text-center">
                          <span dir="ltr" className="num inline-block whitespace-nowrap text-[15px] font-bold">
                            {fmt(row.actual)}
                            {row.unit === '%' ? '%' : ''}
                          </span>
                          {row.unit !== '%' ? <span className="ms-1 text-[11px] font-normal text-ink-soft">{row.unit}</span> : null}
                          {row.sub ? (
                            <span dir="ltr" className="num mt-0.5 block text-[10.5px] font-normal text-ink-soft">
                              = {row.sub}
                            </span>
                          ) : null}
                        </Td>
                        <Td className="no-print">
                          <RangeMeter min={row.min} max={row.max} actual={row.actual} ok={okRow} label={row.label} />
                        </Td>
                        <Td className="text-center">
                          {!hasLimit ? (
                            <Badge>معلوماتي</Badge>
                          ) : okRow ? (
                            <Badge tone="brand" icon={Check}>
                              داخل الحد
                            </Badge>
                          ) : (
                            <Badge tone="danger" icon={X}>
                              خارج الحد
                            </Badge>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line-soft px-4 py-3">
              <span className="text-[12px] font-semibold text-ink-soft">قيود أخرى:</span>
              {result.checks
                .filter((c) => OTHER_CHECK_IDS.includes(c.id))
                .map((c) => (
                  <Badge key={c.id} tone={c.ok ? 'brand' : 'danger'} icon={c.ok ? Check : X}>
                    {c.label}: {n1(c.actual)}%{' '}
                    <span className="font-normal opacity-80">
                      (الحد {c.cmp === 'ge' ? '≥' : '≤'} {n1(c.limit)}%)
                    </span>
                  </Badge>
                ))}
            </div>
            <p className="border-t border-line-soft px-4 py-2.5 text-[11.5px] leading-relaxed text-ink-soft">
              نسبة Ca:P محسوبة من قيم Ca وP قبل التقريب لخانتين، والأرقام التي بعد علامة = هي التي قُسمت فعلاً، فحكم «داخل الحد» متوافق
              معها. وإذا قسمت الأرقام المعروضة (بخانتين) فقد يظهر فرق صغير من التقريب.
            </p>
          </Card>

          {/* ══ اقتصاديات القطيع ══ */}
          <Card className="mt-4 overflow-hidden">
            <SectionHeading
              icon={Coins}
              title="اقتصاديات القطيع وتكلفة اللتر"
              hint="تُحسب من تكلفة الرأس/يوم أعلاه (العليقة + الإضافات)."
              aside={<Badge tone="brand">حساب تلقائي</Badge>}
            />
            <div className="px-4 py-4 sm:px-5">
              <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold text-ink">عدد الرؤوس في القطيع (اختياري)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    value={herdSize}
                    onChange={(e) => setHerdSize(e.target.value)}
                    placeholder="مثال: 20"
                    aria-label="عدد الرؤوس في القطيع"
                    className="input num h-11 text-[14px] font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold text-ink">إنتاج اللبن المتوقع (لتر/رأس/يوم، اختياري)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    value={milkLiters}
                    onChange={(e) => setMilkLiters(e.target.value)}
                    placeholder={milkHint ? `مثال: ${milkHint}` : 'مثال: 25'}
                    aria-label="إنتاج اللبن المتوقع باللتر للرأس في اليوم"
                    className="input num h-11 text-[14px] font-semibold"
                  />
                </label>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-ctl border border-line bg-muted px-3.5 py-3">
                  <p className="text-[12px] font-semibold text-ink-soft">تكلفة القطيع اليومية</p>
                  <p className="num mt-1 text-[22px] font-bold text-ink">
                    {hasHeads ? n2(herdDaily) : '—'} <span className="text-[12px] font-semibold text-ink-soft">ج.م/يوم</span>
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">{hasHeads ? `${n0(heads)} رأس × ${n2(totalCost)} ج.م` : 'اكتب عدد الرؤوس'}</p>
                </div>
                <div className="rounded-ctl border border-line bg-muted px-3.5 py-3">
                  <p className="text-[12px] font-semibold text-ink-soft">تكلفة القطيع الشهرية</p>
                  <p className="num mt-1 text-[22px] font-bold text-ink">
                    {hasHeads ? n0(herdMonthly) : '—'} <span className="text-[12px] font-semibold text-ink-soft">ج.م/شهر</span>
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">على أساس ٣٠ يوم</p>
                </div>
                <div className={`rounded-ctl border px-3.5 py-3 ${costPerLiter !== null ? 'border-agri-line bg-agri-soft' : 'border-line bg-muted'}`}>
                  <p className="text-[12px] font-semibold text-ink-soft">تكلفة لتر اللبن (علف فقط)</p>
                  <p className={`num mt-1 text-[22px] font-bold ${costPerLiter !== null ? 'text-forest' : 'text-ink'}`}>
                    {costPerLiter !== null ? n2(costPerLiter) : '—'} <span className="text-[12px] font-semibold text-ink-soft">ج.م/لتر</span>
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">{hasLiters ? `على ${n1(liters)} لتر/يوم` : 'اكتب إنتاج اللبن'}</p>
                </div>
              </div>
              <p className="no-print mt-2.5 text-[11.5px] leading-relaxed text-ink-soft">
                تكلفة اللتر تمثل نصيب العلف والإضافات فقط، ولا تشمل العمالة والكهرباء والأدوية. الشهر = ٣٠ يوماً.
              </p>
            </div>
          </Card>

          {/* ══ المقارنة بالخلطة التقليدية ══ */}
          <Card className="mt-4 overflow-hidden">
            <SectionHeading
              icon={Milk}
              title="الوفر مقابل الخلطة التقليدية"
              hint="الخلطة التقليدية محسوبة بنفس المحرك ونفس احتياجات الفئة ونفس الحدود، لكن على خامات محدودة: الخشن الذي فعّلته + ذرة صفراء مجروشة + كسب صويا 44% + ردة قمح + الإضافات المعدنية، وبنفس أسعارك."
              aside={<Badge tone="brand">حساب تلقائي</Badge>}
            />
            <div className="px-4 py-4 sm:px-5">
              {tradOk ? (
                <>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-ctl border border-line bg-muted px-3.5 py-3">
                      <p className="text-[12px] font-semibold text-ink-soft">تكلفة الخلطة التقليدية</p>
                      <p className="num mt-1 text-[22px] font-bold text-ink">
                        {n2(tradCost)} <span className="text-[12px] font-semibold text-ink-soft">ج.م/رأس/يوم</span>
                      </p>
                    </div>
                    <div className="rounded-ctl border border-agri-line bg-agri-soft px-3.5 py-3">
                      <p className="text-[12px] font-semibold text-forest">تكلفة الخلطة الذكية</p>
                      <p className="num mt-1 text-[22px] font-bold text-forest">
                        {n2(totalCost)} <span className="text-[12px] font-semibold text-ink-soft">ج.م/رأس/يوم</span>
                      </p>
                    </div>
                    <div className={`rounded-ctl border px-3.5 py-3 ${tradSaving >= 0 ? 'border-agri-line bg-agri-soft' : 'border-err-line bg-err-soft'}`}>
                      <p className="text-[12px] font-semibold text-ink-soft">{tradSaving >= 0 ? 'الوفر' : 'الزيادة'} في اليوم</p>
                      <p className={`num mt-1 text-[22px] font-bold ${tradSaving >= 0 ? 'text-forest' : 'text-err'}`}>
                        {n2(Math.abs(tradSaving))} <span className="text-[12px] font-semibold text-ink-soft">ج.م/يوم</span>
                      </p>
                      <p className="num mt-0.5 text-[12px] text-ink-soft">
                        {n2(Math.abs(tradMonthly))} ج.م/شهر للرأس{tradPct !== null ? ` · ${pct(Math.abs(tradPct))}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[13px] font-semibold leading-relaxed">
                    {tradSaving >= 0 ? 'الوفر' : 'الزيادة'} مقابل الخلطة التقليدية:{' '}
                    <span className={`num font-bold ${tradSaving >= 0 ? 'text-forest' : 'text-err'}`}>{n2(Math.abs(tradSaving))} ج.م</span> للرأس
                    في اليوم، يعني <span className="num font-bold">{n2(Math.abs(tradMonthly))} ج.م</span> في الشهر للرأس (التقليدية {n2(tradCost)}{' '}
                    والذكية {n2(totalCost)} ج.م/يوم).
                  </p>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
                    خامات المقارنة: {trad.names.join('، ')}. المقارنة استرشادية: تقيس فرق الخامات والأسعار، وليس فرق الأداء في الحيوان.
                  </p>
                </>
              ) : (
                <Notice tone="warn" title="الخلطة التقليدية غير محسوبة تلقائياً">
                  {tradReason} اكتب تكلفة خلطتك أدناه لحساب الوفر.
                </Notice>
              )}

              <div className="mt-4 border-t border-line-soft pt-3.5">
                <p className="no-print text-[12px] font-semibold text-ink-soft">
                  أو قارن بخلطتك أنت (اختياري — إذا كانت الخلطة التقليدية ناقصة سعر، أو أردت المقارنة بخلطة تعدّها بنفسك)
                </p>
                <div className="no-print mt-2 flex items-center gap-2 sm:max-w-xs">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    value={currentCost}
                    onChange={(e) => setCurrentCost(e.target.value)}
                    placeholder="تكلفة الرأس/يوم"
                    aria-label="تكلفة خلطة المربي للرأس في اليوم"
                    className="input num h-11 text-[14px] font-semibold"
                  />
                  <span className="shrink-0 text-[12px] font-medium text-ink-soft">ج.م/يوم</span>
                </div>
                <p className="no-print mt-2 text-[12.5px] leading-relaxed">
                  {dailySaving === null ? (
                    <span className="text-ink-soft">اكتب تكلفة خلطتك الحالية لحساب الوفر.</span>
                  ) : (
                    <>
                      <span className={`num font-bold ${dailySaving >= 0 ? 'text-forest' : 'text-err'}`}>
                        {dailySaving >= 0 ? 'وفر ' : 'زيادة '}
                        {n2(Math.abs(dailySaving))} ج.م/يوم
                      </span>
                      <span className="num mt-0.5 block text-ink-soft">
                        {n2(Math.abs(monthlySaving))} ج.م/شهر للرأس{savingPct !== null ? ` · ${pct(Math.abs(savingPct))}` : ''}
                      </span>
                    </>
                  )}
                </p>
                {dailySaving !== null ? (
                  <p className="print-only text-[10.5pt] leading-relaxed">
                    {`خلطة المربي: ${n2(current)} ج.م/يوم · الوفر ${n2(dailySaving)} ج.م/يوم (${n2(monthlySaving)} ج.م/شهر)`}
                  </p>
                ) : null}
              </div>
            </div>
          </Card>

          {/* ══ التوصيات والتنبيهات ══ */}
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {result.recommendations?.length ? (
              <Card className="p-4 sm:p-5">
                <h3 className="mb-2.5 flex items-center gap-2 text-[15px] font-bold text-forest">
                  <Lightbulb size={16} strokeWidth={1.9} aria-hidden="true" />
                  توصيات
                </h3>
                <ul className="space-y-2 text-[13px] leading-relaxed">
                  {result.recommendations.map((r) => (
                    <li key={r} className="rounded-ctl border border-agri-line bg-agri-soft px-3 py-2 text-forest">
                      {r}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}

            {result.advisories?.length ? (
              <Card className="p-4 sm:p-5">
                <h3 className="mb-2.5 flex items-center gap-2 text-[15px] font-bold text-warn-ink">
                  <TriangleAlert size={16} strokeWidth={1.9} aria-hidden="true" />
                  تنبيهات استشارية
                </h3>
                <ul className="space-y-2 text-[13px] leading-relaxed">
                  {result.advisories.map((a) => (
                    <li key={a.kind} className="rounded-ctl border border-warn-line bg-warn-soft px-3 py-2 text-warn-ink">
                      <span className="font-bold">{a.title}: </span>
                      {a.text}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}

            {result.warnings?.length ? (
              <Card className="p-4 sm:p-5">
                <h3 className="mb-2.5 flex items-center gap-2 text-[15px] font-bold text-ink">
                  <Info size={16} strokeWidth={1.9} aria-hidden="true" />
                  ملاحظات على البيانات
                </h3>
                <ul className="space-y-2 text-[12.5px] leading-relaxed text-ink-soft">
                  {result.warnings.map((w) => (
                    <li key={w} className="rounded-ctl bg-muted px-3 py-2">
                      {w}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}

            <Card className="p-4 sm:p-5">
              <h3 className="mb-2.5 flex items-center gap-2 text-[15px] font-bold text-ink">
                <BadgeCheck size={16} strokeWidth={1.9} aria-hidden="true" />
                شفافية الحساب
              </h3>
              <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                <li>• القيم الغذائية على أساس المادة الجافة، والتكلفة = مجموع (كجم طازج × السعر).</li>
                <li>• مادة جافة الخلطة المحققة {pct(result.ration_dm_pct)} (الحد الأدنى {pct(req.ration_dm_min_pct)}).</li>
                <li>• نسبة الخشن {pct(nut.forage_pct)}، وNDF من الخشن {pct(nut.forage_ndf_pct)}.</li>
                <li>• منتجات القطن {pct(nut.cotton_pct)} من المادة الجافة (الحد {pct(result.checks.find((c) => c.id === 'cotton_max')?.limit ?? 15)}).</li>
                <li>• نسبة Ca:P مسموحة من {n1(req.ca_p_min_ratio)} إلى {n1(req.ca_p_max_ratio)}، والكالسيوم حتى {pct(req.ca_max_pct, 2)} من المادة الجافة.</li>
                <li>• أي خامة أقل من 1% من المادة الجافة تظهر في تنبيه، وتُرفع إلى 1% إن لم يزد ذلك التكلفة أكثر من 2%.</li>
                <li>• القيم التقديرية (ثقة منخفضة) مُعلَّمة في جداول الخامات، ومصادرها في تبويب المراجع.</li>
              </ul>
            </Card>
          </div>
        </>
      )}

      {ok && suggestions?.length ? (
        <Card className="no-print mt-4 overflow-hidden">
          <SectionHeading
            icon={Sparkles}
            title="خامات مقترحة لزيادة التحويل والتوفير"
            hint="خامات متاحة في السوق لكنها غير مفعّلة عندك أو بلا سعر — اسأل عن سعرها وفعّلها في قسم «الخامات والأسعار» ولاحظ الفرق في التكلفة."
          />
          <ul className="space-y-2 px-4 py-3.5 sm:px-5">
            {suggestions.map((x) => (
              <li key={x.id} className="rounded-ctl border border-agri-line bg-agri-soft px-3 py-2 text-[12.5px] leading-relaxed text-forest">
                <span className="font-bold">{x.name}</span> — {x.benefit}{' '}
                <span className="text-[11.5px] text-ink-soft">({x.reason === 'no_price' ? 'بلا سعر' : 'غير مفعّلة'})</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="mt-5 border-t border-line pt-3.5 text-[11.5px] leading-relaxed text-ink-soft">
        <p>
          احتياجات CP و TDN من جدول الفئة في بياناتك، وحسابها من الوزن ومعدل النمو (NASEM) غير منفذ بعد. غير مغطى في هذه النسخة: عجول
          أقل من 150 كجم، الطلايق، أول 3 أسابيع حليب، الإجهاد الحراري، المعادن الصغرى.
        </p>
        <p className="mt-1">
          التقرير استرشادي، والمراجعة النهائية للطبيب البيطري / خبير التغذية. المصادر الكاملة في تبويب «المراجع والشفافية العلمية».
        </p>
        <p className="print-only mt-6">توقيع الطبيب / المهندس: ....................................................</p>
      </div>
    </div>
  );
}
