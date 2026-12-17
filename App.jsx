import { useEffect, useMemo, useState } from 'react';
import { data } from './data/index.js';
import { solveRation, NOT_COVERED_AR } from './engine/solveRation.js';
import { compareTraditionalMix } from './engine/traditionalMix.js';
import { ADDITIVES, computeAdditions, defaultAdditiveSettings, needsMycotoxinBinder, BINDER_KEY } from './lib/additives.js';
import { suggestIngredients } from './lib/suggestions.js';
import { load, save, remove } from './lib/storage.js';
import { n1, n2 } from './lib/format.js';
import { Badge, Card, Notice, SectionHeading, Toggle } from './components/ui.jsx';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import { isSupabaseConfigured, PAYMENT, hasPaymentNumber } from './lib/supabase.js';
import AccountChip from './components/AccountChip.jsx';
import AuthModal from './components/AuthModal.jsx';
import PaywallModal from './components/PaywallModal.jsx';
import CategoryPicker from './components/CategoryPicker.jsx';
import IngredientsPanel from './components/IngredientsPanel.jsx';
import LabModal from './components/LabModal.jsx';
import ResultView from './components/ResultView.jsx';
import ReferencesView from './components/ReferencesView.jsx';

const { ingredients, requirements, bounds, engineRules, sources, pricesSample } = data;
const BICARB_ID = ingredients.find((i) => i.name === 'بيكربونات صوديوم')?.id;

const defaultEnabled = () => Object.fromEntries(ingredients.map((i) => [i.id, true]));

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

function Shell() {
  const { user, profile, ready, requestCalculation } = useAuth();
  const [tab, setTab] = useState('calc'); // calc | refs
  const [view, setView] = useState('form'); // form | result
  const [category, setCategory] = useState(() => load('category', requirements[0].category));
  const [enabled, setEnabled] = useState(() => load('enabled', defaultEnabled));
  const [prices, setPrices] = useState(() => load('prices', {}));
  const [lab, setLab] = useState(() => load('lab', {}));
  const [doses, setDoses] = useState(() => load('doses', { salt: 0.5, premix: 0.5 }));
  const [bicarb, setBicarb] = useState(() => load('bicarb', true));
  const [farmName, setFarmName] = useState(() => load('farm', ''));
  const [currentCost, setCurrentCost] = useState(() => load('currentCost', ''));
  const [herdSize, setHerdSize] = useState(() => load('herdSize', ''));
  const [milkLiters, setMilkLiters] = useState(() => load('milkLiters', ''));
  const [usedSample, setUsedSample] = useState(false);
  const [labTarget, setLabTarget] = useState(null);
  const [result, setResult] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [additions, setAdditions] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [binderRecommended, setBinderRecommended] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [addons, setAddons] = useState(() => load('addons', defaultAdditiveSettings()));
  const [authOpen, setAuthOpen] = useState(false);
  const [authReason, setAuthReason] = useState('');
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [gateNotice, setGateNotice] = useState(null);
  const [solving, setSolving] = useState(false);

  // آخر نتيجة محفوظة مربوطة بالحساب نفسه: مفتاح التخزين بيتضمن هوية الحساب،
  // فمفيش نتيجة حساب تظهر لحساب تاني على نفس المتصفح. وقبل ما نعرف مين داخل
  // (ready = false) مفيش أي نتيجة محفوظة بتتعرض خالص.
  const ownerKey = !isSupabaseConfigured ? 'local' : user?.id ? `u-${user.id}` : null;
  const [loadedOwner, setLoadedOwner] = useState(undefined);

  useEffect(() => {
    if (!ready) return;
    if (loadedOwner === ownerKey) return;
    // نتيجة الحساب اللي كان داخل بتتشال من الشاشة قبل أي عرض
    setResult(null);
    setComparison(null);
    setAdditions(null);
    setSuggestions([]);
    setBinderRecommended(false);
    setSavedAt(null);
    setView('form');
    setLoadedOwner(ownerKey);
    remove('lastResult'); // مفتاح قديم غير مربوط بحساب (نسخة سابقة) — بيتشال
    if (!ownerKey) return;
    const snap = load(`lastResult:${ownerKey}`, null);
    if (snap && snap.result) {
      setResult(snap.result);
      setComparison(snap.comparison ?? null);
      setAdditions(snap.additions ?? null);
      setSuggestions(Array.isArray(snap.suggestions) ? snap.suggestions : []);
      setBinderRecommended(Boolean(snap.binderRecommended));
      setSavedAt(snap.savedAt ?? null);
      setView('result');
    }
  }, [ready, ownerKey, loadedOwner]);

  useEffect(() => save('category', category), [category]);
  useEffect(() => save('enabled', enabled), [enabled]);
  useEffect(() => save('prices', prices), [prices]);
  useEffect(() => save('lab', lab), [lab]);
  useEffect(() => save('doses', doses), [doses]);
  useEffect(() => save('bicarb', bicarb), [bicarb]);
  useEffect(() => save('farm', farmName), [farmName]);
  useEffect(() => save('currentCost', currentCost), [currentCost]);
  useEffect(() => save('herdSize', herdSize), [herdSize]);
  useEffect(() => save('milkLiters', milkLiters), [milkLiters]);
  useEffect(() => save('addons', addons), [addons]);

  const req = useMemo(() => requirements.find((r) => r.category === category) || requirements[0], [category]);

  const enabledIds = useMemo(
    () => ingredients.filter((i) => enabled[i.id] !== false && (i.id !== BICARB_ID || bicarb)).map((i) => i.id),
    [enabled, bicarb],
  );

  const priceNumbers = useMemo(() => {
    const out = {};
    for (const [id, v] of Object.entries(prices)) {
      if (v === '' || v === null || v === undefined) continue;
      const num = Number(v);
      if (Number.isFinite(num) && num >= 0) out[id] = num;
    }
    return out;
  }, [prices]);

  const pricedCount = Object.keys(priceNumbers).filter((id) => enabled[id] !== false).length;
  const enabledCount = enabledIds.length;

  const setPrice = (id, value) => setPrices((p) => ({ ...p, [id]: value }));
  const toggleIngredient = (id, value) => setEnabled((e) => ({ ...e, [id]: value }));
  const setAddon = (key, patch) => setAddons((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...patch } }));

  // تحقق من الجرعات الثابتة قبل الحساب (نفس حدود المحرك في solveRation.js)
  const doseError = useMemo(() => {
    const salt = Number(doses.salt);
    const premix = Number(doses.premix);
    if (!Number.isFinite(salt) || salt < 0 || salt > 2)
      return 'جرعة الملح خارج حدود الإدخال التقنية في التطبيق (0–2% من المادة الجافة). دي حدود إدخال قابلة للتعديل في الكود، مش توصية تغذية.';
    if (!Number.isFinite(premix) || premix < 0 || premix > 3)
      return 'جرعة البريمكس خارج حدود الإدخال التقنية في التطبيق (0–3% من المادة الجافة). دي حدود إدخال قابلة للتعديل في الكود، مش توصية تغذية.';
    return null;
  }, [doses]);

  const resetPrices = () => {
    setPrices({});
    setUsedSample(false);
  };

  const disableAll = () => setEnabled(Object.fromEntries(ingredients.map((i) => [i.id, false])));

  const clearSavedResult = () => {
    if (ownerKey) remove(`lastResult:${ownerKey}`);
    remove('lastResult');
    setResult(null);
    setComparison(null);
    setAdditions(null);
    setSuggestions([]);
    setBinderRecommended(false);
    setSavedAt(null);
    setView('form');
  };

  const anyAddonOn = ADDITIVES.some((a) => Boolean(addons[a.key] && addons[a.key].on));

  // معاينة تكلفة الإضافات في شاشة الإدخال (نفس حساب النتيجة)
  const addonPreview = useMemo(() => computeAdditions(addons), [addons]);

  const fillSample = () => {
    const out = {};
    for (const ing of ingredients) {
      const p = pricesSample.prices[ing.name];
      if (typeof p === 'number') out[ing.id] = p;
    }
    setPrices(out);
    setUsedSample(true);
  };

  const runSolve = () => {
    const fixedDoses = {
      'ملح طعام': Number(doses.salt),
      'بريمكس أملاح وفيتامينات': Number(doses.premix),
    };
    const res = solveRation({
      category,
      prices: priceNumbers,
      enabledIngredients: enabledIds,
      lab,
      fixedDoses,
      ingredients,
      requirements,
      bounds,
      engineRules,
    });
    // المقارنة بالخلطة التقليدية: نفس المحرك على خامات محدودة وبنفس الأسعار.
    // بتتحسب مرة واحدة مع الحساب، والنتيجة بتتبعت للتقرير جاهزة.
    // الإضافات اليومية: بتتحسب بره المحرك وبتتضاف على التكلفة، ومش قيد على الخلطة
    const nextAdditions = computeAdditions(addons);
    const nextBinder = res.ok ? needsMycotoxinBinder(res.ingredients) : false;
    const nextSuggestions = suggestIngredients({
      ingredients,
      enabled,
      prices: priceNumbers,
      category,
      limit: 3,
    });
    const nextComparison = res.ok
      ? compareTraditionalMix({
          category,
          prices: priceNumbers,
          enabledIngredients: enabledIds,
          lab,
          fixedDoses,
          ingredients,
          requirements,
          bounds,
          engineRules,
        })
      : null;

    setResult(res);
    setAdditions(nextAdditions);
    setBinderRecommended(nextBinder);
    setSuggestions(nextSuggestions);
    setComparison(nextComparison);

    // حفظ آخر نتيجة على الجهاز: إعادة تحميل الصفحة مش بتضيّع النتيجة ولا بتستهلك تجربة جديدة
    const snapshot = {
      result: res,
      comparison: nextComparison,
      additions: nextAdditions,
      suggestions: nextSuggestions,
      binderRecommended: nextBinder,
      savedAt: new Date().toISOString(),
    };
    save(`lastResult:${ownerKey}`, snapshot);
    setSavedAt(snapshot.savedAt);

    setView('result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // بوابة الحساب: التحقق من التجربة/الاشتراك قبل الحساب.
  // لو Supabase مش مضبوط، التطبيق يفتح مفتوح للتجربة المحلية.
  const solve = async () => {
    if (doseError) {
      setGateNotice(null);
      return;
    }
    setGateNotice(null);
    if (!isSupabaseConfigured) {
      runSolve();
      return;
    }
    if (!user) {
      setAuthReason('سجّل الدخول الأول عشان نعرف حسابك وتحسب تجربتك المجانية.');
      setAuthOpen(true);
      return;
    }
    setSolving(true);
    const gate = await requestCalculation();
    setSolving(false);
    if (gate.allowed === false) {
      setPaywallOpen(true);
      return;
    }
    if (gate.degraded) {
      setGateNotice('تعذر التحقق من حسابك دلوقتي، فهنكمل الحساب. لو الحساب مش مفعل هيظهرلك التنبيه تاني.');
    }
    runSolve();
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-[15px] font-black text-white">ع</span>
            <div>
              <h1 className="text-[15px] font-extrabold leading-tight">مقنن العليقة الذكي</h1>
              <p className="text-[10.5px] leading-tight text-ink-soft">أقل تكلفة · على أساس المادة الجافة · 11 فئة</p>
            </div>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <AccountChip onOpenAuth={() => { setAuthReason(''); setAuthOpen(true); }} onOpenPaywall={() => setPaywallOpen(true)} />
          </div>
          <nav className="flex items-center gap-1 rounded-xl border border-line bg-card p-1">
            <button
              type="button"
              onClick={() => {
                setTab('calc');
                setView('form');
              }}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-bold ${tab === 'calc' ? 'bg-brand text-white' : 'text-ink-soft hover:bg-line-soft'}`}
            >
              الحاسبة
            </button>
            <button
              type="button"
              onClick={() => setTab('refs')}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-bold ${tab === 'refs' ? 'bg-brand text-white' : 'text-ink-soft hover:bg-line-soft'}`}
            >
              المراجع والشفافية العلمية
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-4 pb-16 sm:px-5">
        {gateNotice && tab !== 'refs' ? (
          <div className="mb-3">
            <Notice tone="amber">{gateNotice}</Notice>
          </div>
        ) : null}
        {tab === 'refs' ? (
          <ReferencesView sources={sources} engineRules={engineRules} ingredientCount={ingredients.length} />
        ) : view === 'result' && result ? (
          <ResultView
            result={result}
            comparison={comparison}
            additions={additions}
            suggestions={suggestions}
            binderRecommended={binderRecommended}
            binderOn={!!(addons && addons[BINDER_KEY] && addons[BINDER_KEY].on)}
            farmName={farmName}
            setFarmName={setFarmName}
            currentCost={currentCost}
            setCurrentCost={setCurrentCost}
            herdSize={herdSize}
            setHerdSize={setHerdSize}
            milkLiters={milkLiters}
            setMilkLiters={setMilkLiters}
            savedAt={savedAt}
            onClearSaved={clearSavedResult}
            onBack={() => setView('form')}
            onPrint={() => window.print()}
          />
        ) : (
          <div className="space-y-3.5">
            {isSupabaseConfigured && !user ? (
              <Notice tone="brand" title="الحساب">
                التطبيق شغال بحساب: سجّل الدخول (أو اعمل حساب) عشان تحسب. في تجربة مجانية محدودة، والاشتراك بيتفعل بعد التحويل.
              </Notice>
            ) : null}
            <Notice tone="amber" title="النسخة دي بتغطي 11 فئة">
              مش مغطى في النسخة الحالية: {NOT_COVERED_AR.join('، ')}. لو حيوانك من دول، النتيجة استرشادية ومحتاجة مراجعة طبيب.
            </Notice>

            <Card className="overflow-hidden">
              <SectionHeading step="١" title="اختار الفئة" hint="كل فئة لها احتياجاتها وحدودها من ملفات بياناتك" aside={<Badge tone="brand">مادة جافة مأكولة {req.dmi_kg_day} كجم/يوم</Badge>} />
              <CategoryPicker requirements={requirements} value={category} onChange={setCategory} />
            </Card>

            <Card className="overflow-hidden">
              <SectionHeading
                step="٢"
                title="الخامات والأسعار"
                hint="فعّل اللي متاح عندك، واكتب سعر الكيلو الطازج. آخر أسعار تكتبها محفوظة في المتصفح."
                aside={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>
                      {enabledCount} خامة مفعّلة · {pricedCount} لها سعر
                    </Badge>
                    <button
                      type="button"
                      onClick={fillSample}
                      className="rounded-lg border border-amber-line bg-amber-soft px-2.5 py-1 text-[11.5px] font-bold text-amber-ink hover:brightness-[0.98]"
                    >
                      تعبئة أسعار استرشادية للتجربة
                    </button>
                    <button
                      type="button"
                      onClick={() => setEnabled(defaultEnabled())}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      تفعيل الكل
                    </button>
                    <button
                      type="button"
                      onClick={disableAll}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      تعطيل الكل
                    </button>
                    <button
                      type="button"
                      onClick={resetPrices}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      تصفير الأسعار
                    </button>
                  </div>
                }
              />
              {usedSample ? (
                <div className="px-4 pt-3">
                  <Notice tone="amber">
                    الأسعار دي <strong>استرشادية للتجربة فقط</strong> (أرقام تجريبية مش أسعار سوق). اكتب أسعارك الحقيقية قبل أي
                    قرار شراء.
                  </Notice>
                </div>
              ) : null}
              <IngredientsPanel
                ingredients={ingredients}
                enabled={enabled}
                prices={prices}
                lab={lab}
                onToggle={toggleIngredient}
                onPrice={setPrice}
                onLab={setLab}
                onOpenLab={setLabTarget}
              />
            </Card>

            <Card className="overflow-hidden">
              <SectionHeading
                step="٣"
                title="إضافات رفع التحويل وحماية القطيع"
                hint="اختيارية — جرعة بالجرام للرأس في اليوم، وسعر الكيلو لو متاح. بتتضاف على التكلفة اليومية، ومش بتدخل في معادلة أقل تكلفة ولا في قيود الخلطة."
                aside={
                  addonPreview.has_cost ? (
                    <Badge tone="brand">{n2(addonPreview.total)} ج.م/يوم</Badge>
                  ) : anyAddonOn ? (
                    <Badge tone="amber">مفعّلة — محتاجة سعر</Badge>
                  ) : (
                    <Badge>مقفولة</Badge>
                  )
                }
              />
              <div className="divide-y divide-line-soft">
                {ADDITIVES.map((a) => {
                  const v = addons[a.key] || {};
                  const grams = Number(v.grams);
                  const price = Number(v.price);
                  const cost =
                    v.on && Number.isFinite(grams) && grams > 0 && Number.isFinite(price) && price > 0
                      ? (grams / 1000) * price
                      : null;
                  return (
                    <div key={a.key} className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Toggle checked={!!v.on} onChange={(next) => setAddon(a.key, { on: next })} label={a.name} id={`addon-${a.key}`} />
                          <span className="text-[13px] font-bold">{a.name}</span>
                          {a.key === BINDER_KEY ? <Badge tone="amber">مهمة مع الذرة والسيلاج وDDGS</Badge> : null}
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">
                          {a.benefit} · {a.dose_note}
                        </p>
                      </div>
                      <div className="flex items-end gap-2">
                        <label className="block w-24 shrink-0">
                          <span className="mb-1 block text-[10.5px] font-semibold text-ink-soft">جم/رأس/يوم</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="1"
                            disabled={!v.on}
                            value={v.grams ?? ''}
                            onChange={(e) => setAddon(a.key, { grams: e.target.value })}
                            aria-label={`جرعة ${a.name} بالجرام للرأس في اليوم`}
                            className="tnum w-full rounded-lg border border-line bg-card px-2 py-1.5 text-[12.5px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-50"
                          />
                        </label>
                        <label className="block w-28 shrink-0">
                          <span className="mb-1 block text-[10.5px] font-semibold text-ink-soft">سعر الكيلو (اختياري)</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="1"
                            disabled={!v.on}
                            value={v.price ?? ''}
                            onChange={(e) => setAddon(a.key, { price: e.target.value })}
                            aria-label={`سعر كيلو ${a.name}`}
                            className="tnum w-full rounded-lg border border-line bg-card px-2 py-1.5 text-[12.5px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-50"
                          />
                        </label>
                        <span className="w-20 shrink-0 pb-1.5 text-[11.5px] font-bold text-ink-soft">
                          {cost !== null ? `${n2(cost)} ج.م/يوم` : v.on ? 'محتاج سعر' : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <SectionHeading step="٤" title="الجرعات الثابتة والبيكربونات" hint="الملح والبريمكس جرعة ثابتة من بطاقة المنتج — والبيكربونات اختيارية تماماً في كل الفئات (الحد الأدنى 0)" />
              <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-3 sm:px-5">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">ملح طعام (% من المادة الجافة)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={doses.salt}
                    onChange={(e) => setDoses((d) => ({ ...d, salt: e.target.value }))}
                    className="tnum w-full rounded-xl border border-line bg-card px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-semibold text-ink-soft">بريمكس أملاح وفيتامينات (% من المادة الجافة)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={doses.premix}
                    onChange={(e) => setDoses((d) => ({ ...d, premix: e.target.value }))}
                    className="tnum w-full rounded-xl border border-line bg-card px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-[#faf9f5] px-3 py-2">
                  <span>
                    <span className="block text-[12.5px] font-bold">بيكربونات صوديوم</span>
                    <span className="block text-[10.5px] text-ink-soft">اختيارية — تظهر توصية عند ارتفاع النشا أو قلة الخشن</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={bicarb}
                    onChange={(e) => setBicarb(e.target.checked)}
                    className="h-4 w-4 accent-[#1f6f4a]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-3 sm:px-5">
                <div className="space-y-1">
                  <p className="text-[11.5px] leading-relaxed text-ink-soft">
                    {req.category} · مادة جافة مأكولة {req.dmi_kg_day} كجم/يوم · ثقة الاحتياجات: {req.confidence}
                  </p>
                  <p className="tnum text-[11px] leading-relaxed text-ink-soft">
                    حدود الفئة: NDF {n1(req.ndf_min_pct)}–{n1(req.ndf_max_pct)}% · النشا {req.starch_min_pct !== undefined ? `${n1(req.starch_min_pct)}–` : '≤ '}
                    {n1(req.starch_max_pct)}% · Ca {n2(req.ca_min_pct)}–{n2(req.ca_max_pct)}% · Ca:P {n1(req.ca_p_min_ratio)}–{n1(req.ca_p_max_ratio)}
                  </p>
                  {isSupabaseConfigured ? (
                    <p className="text-[11px] leading-relaxed text-ink-soft">
                      التجربة المجانية محتاجة تسجيل دخول سريع بالإيميل (حساب واحد = تجربة حساب واحدة).
                      {PAYMENT.price ? ` سعر الاشتراك: ${PAYMENT.price}.` : ''}
                      {hasPaymentNumber ? ` للاشتراك: ${PAYMENT.number} (${PAYMENT.methods}).` : ''}
                    </p>
                  ) : null}
                  {doseError ? (
                    <p role="alert" className="rounded-lg bg-danger-soft px-2.5 py-1.5 text-[11.5px] font-semibold text-danger">
                      {doseError}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={solve}
                  disabled={solving || Boolean(doseError)}
                  className="w-full rounded-xl bg-brand px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm hover:bg-brand-dark disabled:opacity-60 sm:w-auto"
                >
                  {solving ? 'بنحسب…' : 'احسب أقل تكلفة'}
                </button>
              </div>
            </Card>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-line bg-card px-3 py-4 text-center text-[10.5px] leading-relaxed text-ink-soft sm:px-5">
        القيم الغذائية على أساس المادة الجافة · التكلفة = مجموع (كجم طازج × السعر) ·{' '}
        {isSupabaseConfigured
          ? 'التطبيق بحساب مجاني بيسمح بتجربة حساب واحدة، والاشتراك بيتفعّل بعد التحويل · أسعارك محفوظة على جهازك.'
          : 'نسخة تجريبية محلية بدون حساب · أسعارك محفوظة على جهازك.'}
      </footer>

      {authOpen ? (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          reason={authReason}
        />
      ) : null}

      {paywallOpen ? (
        <PaywallModal onClose={() => setPaywallOpen(false)} trialLimit={profile.trial_limit} />
      ) : null}

      {labTarget ? (
        <LabModal
          ingredient={labTarget}
          values={lab[labTarget.id]}
          onClose={() => setLabTarget(null)}
          onSave={(vals) => {
            setLab((prev) => {
              const next = { ...prev };
              if (Object.keys(vals).length === 0) delete next[labTarget.id];
              else next[labTarget.id] = vals;
              return next;
            });
            setLabTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
