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
import { BookOpen, Calculator, CheckCheck, CircleSlash, RotateCcw, Sparkles } from 'lucide-react';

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

  // آخر نتيجة محفوظة مرتبطة بالحساب نفسه: مفتاح التخزين يتضمن هوية الحساب،
  // فلا تظهر نتيجة حساب لحساب آخر على المتصفح نفسه. وقبل تحديد الحساب
  // (ready = false) لا تُعرض أي نتيجة محفوظة.
  const ownerKey = !isSupabaseConfigured ? 'local' : user?.id ? `u-${user.id}` : null;
  const [loadedOwner, setLoadedOwner] = useState(undefined);

  useEffect(() => {
    if (!ready) return;
    if (loadedOwner === ownerKey) return;
    // تُزال نتيجة الحساب السابق من الشاشة قبل أي عرض
    setResult(null);
    setComparison(null);
    setAdditions(null);
    setSuggestions([]);
    setBinderRecommended(false);
    setSavedAt(null);
    setView('form');
    setLoadedOwner(ownerKey);
    remove('lastResult'); // مفتاح قديم غير مرتبط بحساب (نسخة سابقة) — يُحذف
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
      return 'جرعة الملح خارج حدود الإدخال التقنية في التطبيق (0–2% من المادة الجافة). هذه حدود إدخال قابلة للتعديل في الكود، وليست توصية تغذية.';
    if (!Number.isFinite(premix) || premix < 0 || premix > 3)
      return 'جرعة البريمكس خارج حدود الإدخال التقنية في التطبيق (0–3% من المادة الجافة). هذه حدود إدخال قابلة للتعديل في الكود، وليست توصية تغذية.';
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
    // تُحسب مرة واحدة مع الحساب، وتُرسل النتيجة إلى التقرير جاهزة.
    // الإضافات اليومية: تُحسب خارج المحرك وتُضاف إلى التكلفة، وليست قيداً على الخلطة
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

    // حفظ آخر نتيجة على الجهاز: إعادة تحميل الصفحة لا تُفقد النتيجة ولا تستهلك تجربة جديدة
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
  // إذا لم يكن Supabase مضبوطاً، يفتح التطبيق مفتوحاً للتجربة المحلية.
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
      setAuthReason('سجّل الدخول أولاً لنربط الحساب وتُحسب تجربتك المجانية.');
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
      setGateNotice('تعذر التحقق من حسابك الآن، وسيُستكمل الحساب. إذا لم يكن الحساب مفعّلاً فسيظهر التنبيه مرة أخرى.');
    }
    runSolve();
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="no-print sticky top-0 z-30 border-b border-brand-deep/50 bg-brand text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="brand-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-1">
              <img src="/logo.png" alt="شعار علفة رابح" width="36" height="36" className="h-full w-full object-contain" />
            </span>
            <div>
              <h1 className="text-[15px] font-extrabold leading-tight">
                علفة رابح <span className="text-gold">|</span> Alfet Rabeh
              </h1>
              <p className="mt-0.5 text-[10.5px] leading-tight text-white/75">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
            </div>
          </div>
          <nav className="flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('calc');
                setView('form');
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition-colors ${
                tab === 'calc' ? 'bg-gold text-[#1e2a22]' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Calculator size={15} strokeWidth={1.6} aria-hidden="true" />
              الحاسبة
            </button>
            <button
              type="button"
              onClick={() => setTab('refs')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition-colors ${
                tab === 'refs' ? 'bg-gold text-[#1e2a22]' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <BookOpen size={15} strokeWidth={1.6} aria-hidden="true" />
              المراجع والشفافية العلمية
            </button>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <AccountChip onOpenAuth={() => { setAuthReason(''); setAuthOpen(true); }} onOpenPaywall={() => setPaywallOpen(true)} />
          </div>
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
                التطبيق يعمل بحساب: سجّل الدخول (أو أنشئ حساباً) لإجراء الحساب. هناك تجربة مجانية محدودة، ويُفعّل الاشتراك بعد التحويل.
              </Notice>
            ) : null}
            <Notice tone="amber" title="تغطي هذه النسخة 11 فئة">
              غير مغطى في النسخة الحالية: {NOT_COVERED_AR.join('، ')}. وإذا كان حيوانك من هذه الفئات فالنتيجة استرشادية وتحتاج مراجعة الطبيب.
            </Notice>

            <Card className="overflow-hidden">
              <SectionHeading step="١" title="اختر الفئة" hint="لكل فئة احتياجاتها وحدودها من ملفات البيانات" aside={<Badge tone="brand">مادة جافة مأكولة {req.dmi_kg_day} كجم/يوم</Badge>} />
              <CategoryPicker requirements={requirements} value={category} onChange={setCategory} />
            </Card>

            <Card className="overflow-hidden">
              <SectionHeading
                step="٢"
                title="الخامات والأسعار"
                hint="فعّل ما هو متاح لديك، واكتب سعر الكيلو الطازج. تُحفظ آخر الأسعار المدخلة في المتصفح."
                aside={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>
                      {enabledCount} خامة مفعّلة · {pricedCount} لها سعر
                    </Badge>
                    <button
                      type="button"
                      onClick={fillSample}
                      className="flex items-center gap-1 rounded-lg border border-gold-line bg-gold-soft px-2.5 py-1 text-[11.5px] font-bold text-amber-ink hover:brightness-[0.98]"
                    >
                      <Sparkles size={13} strokeWidth={1.6} aria-hidden="true" />
                      تعبئة أسعار استرشادية للتجربة
                    </button>
                    <button
                      type="button"
                      onClick={() => setEnabled(defaultEnabled())}
                      className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      <CheckCheck size={13} strokeWidth={1.6} aria-hidden="true" />
                      تفعيل الكل
                    </button>
                    <button
                      type="button"
                      onClick={disableAll}
                      className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      <CircleSlash size={13} strokeWidth={1.6} aria-hidden="true" />
                      تعطيل الكل
                    </button>
                    <button
                      type="button"
                      onClick={resetPrices}
                      className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft hover:bg-line-soft"
                    >
                      <RotateCcw size={13} strokeWidth={1.6} aria-hidden="true" />
                      تصفير الأسعار
                    </button>
                  </div>
                }
              />
              {usedSample ? (
                <div className="px-4 pt-3">
                  <Notice tone="amber">
                    هذه الأسعار <strong>استرشادية للتجربة فقط</strong> (أرقام تجريبية وليست أسعار السوق). اكتب أسعارك الحقيقية قبل أي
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
                hint="اختيارية — جرعة بالجرام للرأس يومياً، وسعر الكيلو إن توفّر. تُضاف إلى التكلفة اليومية، ولا تدخل في معادلة أقل تكلفة ولا في قيود الخلطة."
                aside={
                  addonPreview.has_cost ? (
                    <Badge tone="brand">{n2(addonPreview.total)} ج.م/يوم</Badge>
                  ) : anyAddonOn ? (
                    <Badge tone="amber">مفعّلة — تحتاج سعراً</Badge>
                  ) : (
                    <Badge>غير مفعّلة</Badge>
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
                          {a.key === BINDER_KEY ? <Badge tone="amber">مهمة مع الذرة والسيلاج وكسب الذرة DDGS</Badge> : null}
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
                          {cost !== null ? `${n2(cost)} ج.م/يوم` : v.on ? 'يحتاج سعراً' : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <SectionHeading step="٤" title="الجرعات الثابتة والبيكربونات" hint="الملح والبريمكس جرعة ثابتة من بطاقة المنتج، والبيكربونات اختيارية في جميع الفئات (الحد الأدنى 0)" />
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
                <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2">
                  <span>
                    <span className="block text-[12.5px] font-bold">بيكربونات صوديوم</span>
                    <span className="block text-[10.5px] text-ink-soft">اختيارية — تظهر التوصية عند ارتفاع النشا أو نقص الألياف الخشنة</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={bicarb}
                    onChange={(e) => setBicarb(e.target.checked)}
                    className="h-4 w-4 accent-[#234b38]"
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
                      التجربة المجانية تتطلب تسجيل دخول سريع بالبريد الإلكتروني (حساب واحد = تجربة واحدة).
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition-colors hover:bg-brand-dark disabled:opacity-60 sm:w-auto"
                >
                  <Calculator size={17} strokeWidth={1.6} aria-hidden="true" />
                  {solving ? 'جارٍ الحساب…' : 'احسب أقل تكلفة'}
                </button>
              </div>
            </Card>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-line bg-card px-3 py-5 text-center text-[10.5px] leading-relaxed text-ink-soft sm:px-5">
        <p className="text-[12px] font-extrabold text-ink">
          علفة رابح <span className="text-gold">|</span> Alfet Rabeh
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-brand">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
        <p className="mt-1.5">أقل تكلفة · على أساس المادة الجافة · 11 فئة إنتاجية</p>
        <p className="mt-1.5">
          القيم الغذائية على أساس المادة الجافة · التكلفة = مجموع (كجم طازج × السعر) ·{' '}
          {isSupabaseConfigured
            ? 'التطبيق بحساب مجاني يسمح بتجربة واحدة لكل حساب، ويُفعّل الاشتراك بعد التحويل · أسعارك محفوظة على جهازك.'
            : 'نسخة تجريبية محلية بدون حساب · أسعارك محفوظة على جهازك.'}
        </p>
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
