import { useEffect, useMemo, useState } from 'react';
import { data } from './data/index.js';
import { solveRation, NOT_COVERED_AR } from './engine/solveRation.js';
import { compareTraditionalMix } from './engine/traditionalMix.js';
import { ADDITIVES, computeAdditions, defaultAdditiveSettings, needsMycotoxinBinder, BINDER_KEY } from './lib/additives.js';
import { suggestIngredients } from './lib/suggestions.js';
import { load, save, remove } from './lib/storage.js';
import { n1, n2 } from './lib/format.js';
import { Badge, Button, Card, Field, Notice, SectionHeading, Toggle } from './components/ui.jsx';
import { AuthProvider, useAuth, GATE_VERIFY_FAILED } from './lib/auth.jsx';
import { isSupabaseConfigured, PAYMENT, hasPaymentNumber } from './lib/supabase.js';
import AccountChip from './components/AccountChip.jsx';
import AuthModal from './components/AuthModal.jsx';
import PaywallModal from './components/PaywallModal.jsx';
import CategoryPicker from './components/CategoryPicker.jsx';
import IngredientsPanel from './components/IngredientsPanel.jsx';
import LabModal from './components/LabModal.jsx';
import ResultView from './components/ResultView.jsx';
import ReferencesView from './components/ReferencesView.jsx';
import ConsultView from './components/ConsultView.jsx';
import RadarCalendarView from './components/RadarCalendarView.jsx';
import AdminView from './components/AdminView.jsx';
import AnnouncementBanner from './components/AnnouncementBanner.jsx';
import { fetchIsAdmin } from './lib/admin.js';
import SavedRationsView from './components/SavedRationsView.jsx';
import InstallPrompt from './components/InstallPrompt.jsx';
import { loadReportMeta, saveReportMeta, clearReportMeta, EMPTY_META, GOVERNORATES } from './lib/reportMeta.js';
import { createRation, countRations, SAVED_LIMIT, RationsUnavailable } from './lib/savedRations.js';
import {
  Beaker,
  BookmarkCheck,
  BookOpen,
  Calculator,
  CheckCheck,
  CircleSlash,
  FlaskConical,
  Layers,
  Radar,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
} from 'lucide-react';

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
  const [tab, setTab] = useState('calc'); // calc | consult | radar | saved | refs | admin
  const [reportMeta, setReportMetaState] = useState(() => loadReportMeta());
  const [savedReload, setSavedReload] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveGov, setSaveGov] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);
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
  const [isAdmin, setIsAdmin] = useState(false);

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

  // صلاحية الإدارة تُقرأ من قاعدة البيانات (صف الحساب نفسه)، والتبويب لا يظهر بدونها.
  useEffect(() => {
    let alive = true;
    if (!ready || !user) {
      setIsAdmin(false);
      return () => {
        alive = false;
      };
    }
    fetchIsAdmin(user.id).then((ok) => {
      if (alive) setIsAdmin(ok);
    });
    return () => {
      alive = false;
    };
  }, [ready, user]);

  useEffect(() => save('category', category), [category]);

  // ── بيانات ترويسة التقرير: تُحفظ على الجهاز فقط ──
  const setReportMeta = (next) => {
    const clean = { farm: next?.farm ?? farmName ?? '', vet: next?.vet ?? '', gov: next?.gov ?? '' };
    setReportMetaState(clean);
    saveReportMeta(clean);
  };
  useEffect(() => {
    saveReportMeta({ farm: farmName, vet: reportMeta.vet, gov: reportMeta.gov });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farmName]);
  const onClearReportMeta = () => {
    clearReportMeta();
    setReportMetaState({ ...EMPTY_META });
    setFarmName('');
  };

  // ── حفظ الخلطة الحالية في حساب المستخدم ──
  const buildRationPayload = (name, governorate) => {
    // نفس أرقام شاشة النتائج بالحرف: تكلفة المحرك + الإضافات اليومية، والوفر مقابل التقليدية
    const addOnTotal = Number(additions?.total || 0);
    const mixCost = Number(result?.cost_per_day || 0);
    const totalCost = result?.ok ? mixCost + addOnTotal : mixCost;
    const tradOk = Boolean(result?.ok) && comparison?.status === 'ok';
    const tradCost = tradOk ? Number(comparison.cost_per_day || 0) + addOnTotal : null;
    const saving = tradCost === null ? null : tradCost - totalCost;
    const round2 = (v) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
    return {
      name: name.trim(),
      category_id: category,
      governorate: governorate || null,
      ingredient_prices: priceNumbers,
      enabled_ingredients: enabledIds,
      settings: {
        lab,
        doses,
        bicarb,
        addons,
        currentCost,
        herdSize,
        milkLiters,
        farmName,
      },
      summary: {
        cost_per_head_day: result?.ok ? round2(totalCost) : null,
        saving_per_day: round2(saving),
        as_fed_total_kg: result ? round2(Number(result.as_fed_total_kg || 0) + Number(additions?.grams_total || 0) / 1000) : null,
        dm_pct: result?.ration_dm_pct ?? null,
      },
    };
  };

  const openSaveModal = () => {
    if (!user) {
      setAuthReason('سجّل الدخول أولاً لتتمكن من حفظ الخلطة في حسابك.');
      setAuthOpen(true);
      return;
    }
    setSaveMsg(null);
    setSaveName(farmName ? `خلطة ${category} — ${farmName}`.slice(0, 80) : `خلطة ${category}`);
    setSaveGov(reportMeta.gov || '');
    setSaveOpen(true);
  };

  const doSaveRation = async () => {
    const name = saveName.trim();
    if (name.length < 1) {
      setSaveMsg('اكتب اسماً للخلطة أولاً.');
      return;
    }
    setSaveBusy(true);
    setSaveMsg(null);
    try {
      const total = await countRations();
      if (total >= SAVED_LIMIT) {
        setSaveMsg(`وصلت إلى الحد الأقصى ${SAVED_LIMIT} خلطة. احذف خلطة قديمة من «خلطاتي المحفوظة» ثم أعد المحاولة.`);
        return;
      }
      await createRation(buildRationPayload(name, saveGov));
      setSaveOpen(false);
      setSavedReload((n) => n + 1);
      setSaveMsg(null);
    } catch (err) {
      if (err instanceof RationsUnavailable) {
        setSaveMsg('ميزة حفظ الخلطات قيد التفعيل حالياً. سيتم تفعيلها بعد تجهيز الجدول على الخادم.');
      } else if (String(err?.message) === 'unauthenticated') {
        setSaveMsg('سجّل الدخول أولاً لحفظ الخلطة.');
      } else {
        setSaveMsg('تعذّر حفظ الخلطة الآن، حاول مرة أخرى.');
      }
    } finally {
      setSaveBusy(false);
    }
  };

  // ── فتح خلطة محفوظة وتحميلها في الحاسبة ──
  const applyRation = (row) => {
    if (!row) return;
    if (row.category_id) setCategory(row.category_id);
    setPrices(row.ingredient_prices && typeof row.ingredient_prices === 'object' ? row.ingredient_prices : {});
    if (Array.isArray(row.enabled_ingredients) && row.enabled_ingredients.length) {
      setEnabled(Object.fromEntries(ingredients.map((i) => [i.id, row.enabled_ingredients.includes(i.id)])));
    }
    const st = row.settings || {};
    setLab(st.lab && typeof st.lab === 'object' ? st.lab : {});
    if (st.doses) setDoses(st.doses);
    if (typeof st.bicarb === 'boolean') setBicarb(st.bicarb);
    if (st.addons) setAddons(st.addons);
    if (st.currentCost !== undefined) setCurrentCost(st.currentCost);
    if (st.herdSize !== undefined) setHerdSize(st.herdSize);
    if (st.milkLiters !== undefined) setMilkLiters(st.milkLiters);
    if (st.farmName) setFarmName(st.farmName);
    if (row.governorate) setReportMeta({ ...reportMeta, gov: row.governorate });
    setTab('calc');
    setView('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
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
  // السياسة: fail-closed — لا حساب إلا بعد رد صريح من السيرفر بـ allowed: true.
  // أي فشل في التحقق (شبكة/كود خطأ/رد غير متوقع/إعداد ناقص) = إيقاف الحساب برسالة عربية واضحة.
  const solve = async () => {
    if (doseError) {
      setGateNotice(null);
      return;
    }
    setGateNotice(null);

    if (!isSupabaseConfigured) {
      const gate = await requestCalculation();
      setGateNotice(gate.message || GATE_VERIFY_FAILED);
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
    if (gate.allowed !== true) {
      if (gate.reason === 'verify_failed') {
        setGateNotice(gate.message || GATE_VERIFY_FAILED);
      } else if (gate.reason === 'unauthenticated') {
        setAuthReason('سجّل الدخول أولاً لنربط الحساب وتُحسب تجربتك المجانية.');
        setAuthOpen(true);
      } else {
        setPaywallOpen(true);
      }
      return;
    }
    runSolve();
  };

  const navBtn = (key, label, Icon) => (
    <button
      type="button"
      onClick={() => {
        setTab(key);
        if (key === 'calc') setView('form');
      }}
      aria-current={tab === key ? 'page' : undefined}
      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[9px] px-3.5 text-[13px] font-bold transition-colors ${
        tab === key ? 'bg-forest text-white shadow-soft' : 'text-ink-soft hover:bg-surface hover:text-forest'
      }`}
    >
      <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <AnnouncementBanner
        onNavigate={(key) => {
          setTab(key);
          if (key === 'calc') setView('form');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
      {/* ══ الترويسة ══════════════════════════════════════════════════ */}
      <header className="no-print sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="brand-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-1 ring-1 ring-line">
                <img src="/logo.png" alt="شعار علفة رابح" width="36" height="36" className="h-full w-full object-contain" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[16px] font-extrabold leading-tight text-forest sm:text-[17px]">
                  علفة رابح <span className="font-sans text-gold">|</span> Alfet Rabeh
                </p>
                <p className="mt-0.5 text-[11px] leading-tight text-ink-soft">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
              </div>
            </div>

            <nav
              className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1 sm:order-2 sm:ms-4 sm:w-auto"
              aria-label="أقسام التطبيق"
            >
              {navBtn('calc', 'الحاسبة', Calculator)}
              {navBtn('consult', 'الاستشارات', Stethoscope)}
              {navBtn('radar', 'الرادار والتقويم الوقائي', Radar)}
              {isAdmin ? navBtn('admin', 'الإدارة', ShieldCheck) : null}
              {navBtn('saved', 'خلطاتي', BookmarkCheck)}
              {navBtn('refs', 'المراجع والشفافية', BookOpen)}
            </nav>

            <div className="order-2 ms-auto flex items-center gap-2 sm:order-3">
              <AccountChip
                onOpenAuth={() => {
                  setAuthReason('');
                  setAuthOpen(true);
                }}
                onOpenPaywall={() => setPaywallOpen(true)}
              />
            </div>
          </div>
        </div>
      </header>

      {/* ══ المحتوى ═══════════════════════════════════════════════════ */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 sm:px-6 sm:py-6 lg:pb-12">
        {gateNotice && tab === 'calc' ? (
          <div className="mb-3">
            <Notice tone="danger">{gateNotice}</Notice>
          </div>
        ) : null}

        {tab === 'saved' ? (
          <SavedRationsView
            reloadKey={savedReload}
            onOpen={applyRation}
            onLogin={() => {
              setAuthReason('سجّل الدخول لحفظ خلطاتك والرجوع إليها في أي وقت.');
              setAuthOpen(true);
            }}
          />
        ) : tab === 'consult' ? (
          <ConsultView />
        ) : tab === 'radar' ? (
          <RadarCalendarView />
        ) : tab === 'admin' && isAdmin ? (
          <AdminView />
        ) : tab === 'refs' ? (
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
            onConsult={() => {
              setTab('consult');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSaveRation={openSaveModal}
            reportMeta={{ ...reportMeta, governorates: GOVERNORATES }}
            setReportMeta={setReportMeta}
            onClearReportMeta={onClearReportMeta}
          />
        ) : (
          <div className="animate-rise space-y-4">
            {/* عنوان الصفحة */}
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div>
                <h1 className="font-display text-[26px] font-extrabold leading-tight text-forest sm:text-[30px]">
                  تركيب عليقة بأقل تكلفة
                </h1>
                <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
                  اختر الفئة الإنتاجية، فعّل الخامات المتاحة عندك، اكتب سعر الكيلو الطازج، ثم احسب. كل القيم الغذائية على أساس
                  المادة الجافة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold" icon={Layers}>
                  {req.category}
                </Badge>
                <Badge tone="neutral" icon={Target}>
                  مادة جافة مأكولة {req.dmi_kg_day} كجم/يوم
                </Badge>
              </div>
            </div>

            {isSupabaseConfigured && !user ? (
              <Notice tone="brand" title="الحساب">
                التطبيق يعمل بحساب: سجّل الدخول (أو أنشئ حساباً) لإجراء الحساب. هناك تجربة مجانية محدودة، ويُفعّل الاشتراك بعد
                التحويل.
              </Notice>
            ) : null}

            <Notice tone="warn" title="تغطي هذه النسخة 11 فئة">
              غير مغطى في النسخة الحالية: {NOT_COVERED_AR.join('، ')}. وإذا كان حيوانك من هذه الفئات فالنتيجة استرشادية وتحتاج
              مراجعة الطبيب.
            </Notice>

            {/* ── ١ الفئة ── */}
            <Card className="overflow-hidden">
              <SectionHeading
                step="١"
                icon={Layers}
                title="الفئة الإنتاجية"
                hint="لكل فئة احتياجاتها وحدودها من ملفات البيانات. بطاقة الفئة تعرض أهم الاحتياجات قبل الاختيار."
                aside={<Badge tone="brand">{requirements.length} فئة</Badge>}
              />
              <CategoryPicker requirements={requirements} value={category} onChange={setCategory} />
            </Card>

            {/* ── ٢ الخامات والأسعار ── */}
            <Card className="overflow-hidden">
              <SectionHeading
                step="٢"
                icon={FlaskConical}
                title="الخامات والأسعار"
                hint="فعّل ما هو متاح لديك، واكتب سعر الكيلو الطازج. تُحفظ آخر الأسعار المدخلة في المتصفح."
                aside={
                  <>
                    <Badge tone="brand">
                      {enabledCount} خامة مفعّلة
                    </Badge>
                    <Badge tone={pricedCount > 0 ? 'neutral' : 'warn'}>{pricedCount} لها سعر</Badge>
                  </>
                }
              />
              {usedSample ? (
                <div className="px-4 pt-3.5 sm:px-5">
                  <Notice tone="warn">
                    هذه الأسعار <strong>استرشادية للتجربة فقط</strong> (أرقام تجريبية وليست أسعار السوق). اكتب أسعارك الحقيقية قبل
                    أي قرار شراء.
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
                actions={
                  <>
                    <Button variant="gold" size="sm" icon={Sparkles} onClick={fillSample}>
                      أسعار استرشادية للتجربة
                    </Button>
                    <Button variant="secondary" size="sm" icon={CheckCheck} onClick={() => setEnabled(defaultEnabled())}>
                      تفعيل الكل
                    </Button>
                    <Button variant="secondary" size="sm" icon={CircleSlash} onClick={disableAll}>
                      تعطيل الكل
                    </Button>
                    <Button variant="ghost" size="sm" icon={RotateCcw} onClick={resetPrices}>
                      تصفير الأسعار
                    </Button>
                  </>
                }
              />
            </Card>

            {/* ── ٣ الإضافات ── */}
            <Card className="overflow-hidden">
              <SectionHeading
                step="٣"
                icon={ShieldCheck}
                title="إضافات رفع التحويل وحماية القطيع"
                hint="اختيارية — جرعة بالجرام للرأس يومياً، وسعر الكيلو إن توفّر. تُضاف إلى التكلفة اليومية، ولا تدخل في معادلة أقل تكلفة ولا في قيود الخلطة."
                aside={
                  addonPreview.has_cost ? (
                    <Badge tone="brand">{n2(addonPreview.total)} ج.م/يوم</Badge>
                  ) : anyAddonOn ? (
                    <Badge tone="warn">مفعّلة — تحتاج سعراً</Badge>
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
                    <div key={a.key} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Toggle checked={!!v.on} onChange={(next) => setAddon(a.key, { on: next })} label={a.name} id={`addon-${a.key}`} />
                          <span className={`text-[14.5px] font-bold ${v.on ? 'text-ink' : 'text-ink-soft'}`}>{a.name}</span>
                          {a.key === BINDER_KEY ? <Badge tone="warn">مهمة مع الذرة والسيلاج وكسب الذرة DDGS</Badge> : null}
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                          {a.benefit} · {a.dose_note}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
                        <label className="block w-[112px] shrink-0">
                          <span className="mb-1 block text-[11px] font-medium text-ink-soft">جم/رأس/يوم</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="1"
                            disabled={!v.on}
                            value={v.grams ?? ''}
                            onChange={(e) => setAddon(a.key, { grams: e.target.value })}
                            aria-label={`جرعة ${a.name} بالجرام للرأس في اليوم`}
                            className="input num h-11 text-center text-[13.5px]"
                          />
                        </label>
                        <label className="block w-[124px] shrink-0">
                          <span className="mb-1 block text-[11px] font-medium text-ink-soft">سعر الكيلو (اختياري)</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="1"
                            disabled={!v.on}
                            value={v.price ?? ''}
                            onChange={(e) => setAddon(a.key, { price: e.target.value })}
                            aria-label={`سعر كيلو ${a.name}`}
                            className="input num h-11 text-center text-[13.5px]"
                          />
                        </label>
                        <span
                          className={`num flex h-11 min-w-[92px] items-center justify-center rounded-ctl px-2 text-[12.5px] font-bold ${
                            cost !== null ? 'bg-agri-soft text-forest' : 'bg-muted text-ink-soft'
                          }`}
                        >
                          {cost !== null ? `${n2(cost)} ج.م/يوم` : v.on ? 'يحتاج سعراً' : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* ── ٤ الجرعات الثابتة ── */}
            <Card className="overflow-hidden">
              <SectionHeading
                step="٤"
                icon={Beaker}
                title="الجرعات الثابتة والبيكربونات"
                hint="الملح والبريمكس جرعة ثابتة من بطاقة المنتج، والبيكربونات اختيارية في جميع الفئات (الحد الأدنى 0)."
              />
              <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-3 sm:px-5">
                <Field label="ملح طعام" unit="% من المادة الجافة">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={doses.salt}
                    onChange={(e) => setDoses((d) => ({ ...d, salt: e.target.value }))}
                    className="input num h-11 text-[14px] font-semibold"
                  />
                </Field>
                <Field label="بريمكس أملاح وفيتامينات" unit="% من المادة الجافة">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={doses.premix}
                    onChange={(e) => setDoses((d) => ({ ...d, premix: e.target.value }))}
                    className="input num h-11 text-[14px] font-semibold"
                  />
                </Field>
                <div className="flex items-center justify-between gap-3 rounded-ctl border border-line bg-muted px-3.5 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-ink">بيكربونات صوديوم</span>
                    <span className="mt-0.5 block text-[11.5px] leading-relaxed text-ink-soft">
                      اختيارية — تظهر التوصية عند ارتفاع النشا أو نقص الألياف الخشنة
                    </span>
                  </span>
                  <Toggle checked={bicarb} onChange={setBicarb} label="بيكربونات صوديوم" />
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-line-soft bg-muted/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[12px] leading-relaxed text-ink-soft">
                    {req.category} · مادة جافة مأكولة {req.dmi_kg_day} كجم/يوم · ثقة الاحتياجات: {req.confidence}
                  </p>
                  <p className="text-[11.5px] leading-relaxed text-ink-soft">
                    حدود الفئة: NDF <span dir="ltr" className="num">{n1(req.ndf_min_pct)}–{n1(req.ndf_max_pct)}%</span> · النشا{' '}
                    <span dir="ltr" className="num">{req.starch_min_pct !== undefined ? `${n1(req.starch_min_pct)}–` : '≤ '}{n1(req.starch_max_pct)}%</span> · Ca{' '}
                    <span dir="ltr" className="num">{n2(req.ca_min_pct)}–{n2(req.ca_max_pct)}%</span> · Ca:P{' '}
                    <span dir="ltr" className="num">{n1(req.ca_p_min_ratio)}–{n1(req.ca_p_max_ratio)}</span>
                  </p>
                  {isSupabaseConfigured ? (
                    <p className="text-[11.5px] leading-relaxed text-ink-soft">
                      التجربة المجانية تتطلب تسجيل دخول سريع بالبريد الإلكتروني (حساب واحد = تجربة واحدة).
                      {PAYMENT.price ? ` سعر الاشتراك: ${PAYMENT.price}.` : ''}
                      {hasPaymentNumber ? ` للاشتراك: ${PAYMENT.number} (${PAYMENT.methods}).` : ''}
                    </p>
                  ) : null}
                  {doseError ? (
                    <p role="alert" className="rounded-ctl border border-err-line bg-err-soft px-3 py-2 text-[12px] font-semibold leading-relaxed text-err">
                      {doseError}
                    </p>
                  ) : null}
                </div>
                <Button
                  size="lg"
                  icon={Calculator}
                  onClick={solve}
                  disabled={solving || Boolean(doseError)}
                  className="w-full shrink-0 sm:w-auto"
                >
                  {solving ? 'جارٍ الحساب…' : 'احسب أقل تكلفة'}
                </Button>
              </div>
            </Card>
          </div>
        )}
      </main>

      {/* ══ شريط الحساب الثابت على الموبايل ═══════════════════════════ */}
      {tab === 'calc' && view === 'form' ? (
        <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-2.5 shadow-[0_-10px_28px_-20px_rgba(21,60,43,0.5)] backdrop-blur lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-bold text-forest">{req.category}</p>
              <p className="num text-[11px] text-ink-soft">
                {enabledCount} خامة مفعّلة · {pricedCount} لها سعر
              </p>
            </div>
            <Button size="md" icon={Calculator} onClick={solve} disabled={solving || Boolean(doseError)} className="shrink-0">
              {solving ? 'جارٍ الحساب…' : 'احسب'}
            </Button>
          </div>
        </div>
      ) : null}

      <InstallPrompt />

      {/* ══ التذييل ═══════════════════════════════════════════════════ */}
      <footer className="no-print border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:px-6 md:grid-cols-3">
          <div>
            <p className="font-display text-[16px] font-extrabold text-forest">
              علفة رابح <span className="font-sans text-gold">|</span> Alfet Rabeh
            </p>
            <p className="mt-1 text-[12.5px] font-semibold text-agri">إعداد وإشراف علمي: د. سماح رابح — طب بيطري</p>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">أقل تكلفة · على أساس المادة الجافة · 11 فئة إنتاجية</p>
          </div>

          <div>
            <p className="text-[12.5px] font-bold text-ink">كيف يُحسب</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
              القيم الغذائية على أساس المادة الجافة · التكلفة = مجموع (كجم طازج × السعر).
            </p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
              {isSupabaseConfigured
                ? 'التطبيق بحساب مجاني يسمح بتجربة واحدة لكل حساب، ويُفعّل الاشتراك بعد التحويل · أسعارك محفوظة على جهازك.'
                : 'نسخة تجريبية محلية بدون حساب · أسعارك محفوظة على جهازك.'}
            </p>
          </div>

          <div>
            <p className="text-[12.5px] font-bold text-ink">المراجع</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
              كل قاعدة ومرجع في تبويب «المراجع والشفافية العلمية»، بما فيه ما لم يُغطَّ بعد.
            </p>
            <button
              type="button"
              onClick={() => {
                setTab('refs');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg text-[12.5px] font-bold text-forest underline decoration-agri/40 underline-offset-4 hover:decoration-agri"
            >
              <BookOpen size={14} strokeWidth={1.9} aria-hidden="true" />
              المراجع والشفافية العلمية
            </button>
          </div>
        </div>
        <div className="border-t border-line-soft">
          <div className="mx-auto max-w-6xl px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft sm:px-6">
            التقرير استرشادي، والمراجعة النهائية للطبيب البيطري / خبير التغذية.
          </div>
        </div>
      </footer>

      {authOpen ? <AuthModal onClose={() => setAuthOpen(false)} reason={authReason} /> : null}

      {saveOpen ? (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-forest-deep/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="حفظ الخلطة">
          <div className="animate-rise w-full max-w-md rounded-t-card border border-line bg-surface p-4 shadow-lift sm:rounded-card sm:p-5">
            <h3 className="font-display text-[17px] font-extrabold text-forest">حفظ الخلطة</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
              تُحفظ الفئة والأسعار والخامات المفعلة والإعدادات، ويمكنك فتحها وتعديلها لاحقاً.
            </p>
            <label className="mt-3 block">
              <span className="mb-1 block text-[12px] font-semibold text-ink">اسم الخلطة (إجباري)</span>
              <input
                type="text"
                value={saveName}
                maxLength={80}
                onChange={(e) => setSaveName(e.target.value)}
                className="input h-11 w-full text-[13.5px]"
                placeholder="مثال: خلطة حلاب 25 لتر — أغسطس"
              />
            </label>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-[12px] font-semibold text-ink">المحافظة (اختياري)</span>
              <select value={saveGov} onChange={(e) => setSaveGov(e.target.value)} className="input h-11 w-full text-[13.5px]">
                <option value="">بدون تحديد</option>
                {GOVERNORATES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            {saveMsg ? (
              <p className="mt-2.5 rounded-ctl border border-warn-line bg-warn-soft px-3 py-2 text-[12px] leading-relaxed text-warn-ink">{saveMsg}</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={doSaveRation} disabled={saveBusy}>
                {saveBusy ? 'جارٍ الحفظ…' : 'حفظ'}
              </Button>
              <Button variant="secondary" onClick={() => setSaveOpen(false)}>
                إلغاء
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {paywallOpen ? <PaywallModal onClose={() => setPaywallOpen(false)} trialLimit={profile.trial_limit} /> : null}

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
