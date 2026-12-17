# مقنن العليقة الذكي — المراحل ١–٤

مشروع React + Vite + Tailwind، فيه البيانات الخمسة زي ما وصلت، ومحرك تركيب العليقة
بأقل تكلفة (Linear Programming) على `javascript-lp-solver`، واختبار يشغّل الـ11 فئة
مرة بسيلاج ومرة بدون سيلاج، وواجهة عربية RTL كاملة للموبايل والديسكتوب مع تقرير PDF.

الواجهة شغالة بدون أي API خارجي: كل الحساب في المتصفح، والمدخلات محفوظة في localStorage.

## التشغيل

```bash
npm install          # تنزيل الحزم
npm run test:engine  # اختبار المحرك: 11 فئة × (بسيلاج / بدون سيلاج) + 6 فحوص
npm run dev          # سيرفر التطوير
npm run build        # بناء للإنتاج في dist/
npm run preview      # معاينة البناء
```

من غير أي إعداد، التطبيق بيفتح كـ**نسخة تجريبية مفتوحة** (بدون تسجيل) — كويس للتجربة المحلية.
عشان تشغّل الحسابات والاشتراك: انسخ `.env.example` لـ`.env` وحط بيانات Supabase (شوف تحت).

الاختبار بيطبع جدول نتائج في التيرمنال، وبيحفظ التفاصيل الكاملة في
`scripts/test-results.json`. لو أي فحص فشل، الأمر بيرجع بكود خطأ.

## الملفات

```
src/
  data/                 الملفات الخمسة زي ما وصلت بالحرف (مفيش تعديل على الأرقام ولا الأسماء)
    ingredients.json    27 خامة (منها شعير مجروش وكسب سمسم)
    requirements.json   11 فئة
    bounds.json         حدود كل خامة في كل فئة
    engine_rules.json   18 قاعدة
    sources.json        21 مرجع
    prices.sample.json  ⚠️ أسعار تجريبية من عندي — مش من ملفاتك (شوف تحت)
    index.js            حزمة البيانات
  engine/
    solveRation.js      المحرك (LP + تشخيص عدم وجود حل)
    traditionalMix.js   مقارنة الخلطة التقليدية (نفس المحرك على خامات محدودة)
  lib/
    additives.js        إضافات رفع التحويل وحماية القطيع (بالجرام) — بره معادلة أقل تكلفة
    suggestions.js      خامات مقترحة لزيادة التحويل والتوفير
    storage.js          حفظ المدخلات في المتصفح
    format.js           تنسيق الأرقام والتواريخ
  components/
    CategoryPicker.jsx  اختيار الفئة
    IngredientsPanel.jsx الخامات والأسعار (موبايل وديسكتوب)
    LabModal.jsx        تحليل المعمل لكل خامة
    ResultView.jsx      النتيجة + التقرير القابل للطباعة
    ReferencesView.jsx  المراجع وأسئلة الأطباء وقواعد المحرك
    ui.jsx              عناصر مشتركة
  App.jsx               الشاشة الرئيسية والتبويبات
  main.jsx / index.css  نقطة البداية + الثيم وخط الطباعة
scripts/
  test-all-categories.mjs
```

## الواجهة (المرحلة ٣)

**تبويب «الحاسبة»** — تلات أقسام:
1. اختيار الفئة (11 فئة) + شريط تنبيه للفئات غير المغطاة.
2. الخامات والأسعار: الـ27 خامة مقسمة خشن / مركزات / إضافات، تشغيل/إيقاف لكل خامة،
   سعر الكيلو الطازج (محفوظ تلقائياً في المتصفح)، زر «تعبئة أسعار استرشادية للتجربة»،
   و«تحليل معمل» لكل خامة (يحل محل القيمة المرجعية).
3. الجرعات الثابتة (ملح وبريمكس) + تشغيل/إيقاف البيكربونات + زر «احسب أقل تكلفة».

**شاشة النتيجة:**
- كروت: تكلفة الرأس/يوم، الوزن الطازج/يوم، تكلفة الطن الطازج، والوفر مقابل الخلطة
  التقليدية (تلقائي) — باليوم والشهر.
- جدول الخلطة: نسبة من المادة الجافة، كجم/رأس/يوم طازج، كجم لكل 1000 كجم طازج، والتكلفة.
- جدول التغذية: المحقق مقابل المطلوب (CP، TDN، NDF، peNDF، النشا، الدهن، Ca، P، Ca:P).
- توصيات وتنبيهات استشارية (جوسيبول، سموم فطرية) وملاحظات على البيانات.
- لو مفيش حل: القيد المتعارض ومقداره ورسالة المحرك، بدون أي تخفيف تلقائي.

**إضافات رفع التحويل وحماية القطيع (اختيارية):** قسم رقم ٣ في الحاسبة، بجرعة بالجرام
للرأس في اليوم وسعر كيلو اختياري:
- خميرة حية: 15 جم/رأس/يوم افتراضياً — تحسين تحويل العلف للتسمين والحلاب.
- مادة رابطة للسموم الفطرية: 20 جم/رأس/يوم افتراضياً — وفيه **توصية تلقائية** في شاشة
  النتيجة لو الخلطة فيها ذرة صفراء مجروشة أو سيلاج ذرة أو DDGS.
- تكلفتها = (الجرام ÷ 1000) × سعر الكيلو، وبتتضاف على التكلفة اليومية للرأس وعلى
  إجمالي جدول الخلطة، وبتظهر كصفوف مستقلة في التقرير المطبوع. **مش بتدخل في معادلة
  أقل تكلفة ولا في أي قيد** — المحرك ما بيعرفهاش أصلاً.
- لو الإضافة مفعّلة من غير سعر، بتظهر في الجدول بـ«—» وبتتقال في الملاحظة إنها مش محسوبة.

**خامات مقترحة لزيادة التحويل والتوفير:** كارت صغير في شاشة النتيجة، بيظهر بس لما تكون
خامة من (مولاس قصب، DDGS ذرة، جلوتوفيد، تفل بنجر مجفف، شعير مجروش، ودهن محمي للحلاب
العالي) مش مفعّلة أو مالهاش سعر — بيعرض ٢–٣ منها بفايدة سطر واحد ودعوة لسؤال المورد
عن السعر وتفعيلها.

**مقارنة الخلطة التقليدية (تلقائية):** في شاشة النتيجة كارت «الوفر مقابل الخلطة
التقليدية» بيحسب تلقائياً:
- تكلفة الخلطة التقليدية وتكلفة الخلطة الذكية، والوفر باليوم والشهر والنسبة.
- الخلطة التقليدية بتتحسب بـ**نفس المحرك** ونفس احتياجات الفئة ونفس الحدود ونفس أسعار
  المربي، بس على خامات محدودة: الخشن اللي مفعّله + ذرة صفراء مجروشة + كسب صويا 44%
  + ردة قمح + الإضافات المعدنية (حجر جيري، ثنائي فوسفات كالسيوم، ملح طعام، بريمكس).
  الأسماء بتتحول لـ id من `ingredients.json` نفسه — مفيش خامة مخترعة.
- الدهن المحمي والبيكربونات مش داخلين في المقارنة (أدوات تحسين في الخلطة الذكية مش
  مكونات في خلطة تقليدية).
- لو الخلطة التقليدية مش قابلة للحساب (ناقص سعر، أو مفيش حل بالخامات المحدودة، أو مفيش
  خشن مفعّل) الكارت بيقول السبب صريح ومش بيعرض رقم تقديري، والمربي بيكتب تكلفة خلطته
  بنفسه في الخانة اليدوية تحت.
- خانة «قارن بخلطتك انت» يدوية واختيارية، للمربي اللي عايز يقارن بخلطة بيعملها بنفسه.

**تقرير PDF:** زر «طباعة / حفظ التقرير PDF» بيفتح تخطيط طباعة A4 نضيف (RTL) فيه اسم
المزرعة/الطبيب، الفئة، سطر الوفر مقابل الخلطة التقليدية، جدول الخلطة بالرأس وبالطن،
والتحليل الغذائي، ومكان للتوقيع.
من المتصفح: Ctrl/Cmd + P ثم «حفظ كـ PDF».

**تبويب «المراجع والشفافية العلمية»:** شفافية الحساب، كل مصادر sources.json، أسئلة
للأطباء، وجدول قواعد المحرك.

## أساس الحساب

- قيم الخامات (CP، TDN، NDF، النشا، EE، Ca، P) **على أساس المادة الجافة DM**،
  وكل احتياجات `requirements.json` على نفس الأساس. مثال: سيلاج الذرة DM 32% و
  NDF 45% و CP 8.5% — دي أرقام على المادة الجافة.
- متغير الحل `x_i` = نسبة الخامة من إجمالي المادة الجافة المأكولة، ومجموعها 100%.
- كجم طازج للخامة = (المادة الجافة المأكولة × نسبة الخامة) ÷ DM%.
- التكلفة = مجموع (كجم طازج × السعر)، والمحرك بيقللها لأقل قيمة.

## استخدام المحرك

```js
import { solveRation } from './src/engine/solveRation.js';
import { data, pricesSample } from './src/data/index.js';

const result = solveRation({
  category: 'حلاب 25 لتر',                 // اسم الفئة زي ما هو في requirements.json
  prices: pricesSample.prices,             // ج.م لكل كجم طازج (بمفتاح id أو اسم الخامة)
  enabledIngredients: undefined,            // undefined = كل الخامات، أو [1,2,7] أو ['سيلاج ذرة']
  lab: { 1: { dm_pct: 40, cp_pct: 9 } },   // تحليل معمل يحل محل القيمة المرجعية
  fixedDoses: { 'بريمكس أملاح وفيتامينات': 1 }, // جرعة الملح/البريمكس الثابتة
  ingredients: data.ingredients,
  requirements: data.requirements,
  bounds: data.bounds,
  engineRules: data.engineRules,
});

if (result.ok) {
  result.cost_per_day;    // ج.م/يوم
  result.as_fed_total_kg; // كجم طازج/يوم
  result.nutrients;       // CP% TDN% NDF% ... على أساس المادة الجافة
  result.ingredients;     // الخلطة: نسبة من المادة الجافة + كجم طازج + تكلفة
  result.checks;          // 16 قيد: القيمة والحد وهل عدّى
  result.recommendations; // توصيات (مثلاً بيكربونات عند ارتفاع النشا)
} else if (result.status === 'infeasible') {
  result.message_ar;      // رسالة عربية: القيد المتعارض ومقداره
  result.blockers;        // [{label, limit, actual, violation, unit}]
} else {
  result.message_ar;      // مدخلات غير صحيحة (فئة غلط، خامة غير موجودة، يوريا...)
}
```

### مقارنة الخلطة التقليدية من الكود

```js
import { compareTraditionalMix } from './src/engine/traditionalMix.js';

const cmp = compareTraditionalMix({
  category: 'حلاب 25 لتر',
  prices,                          // نفس أسعار المربي
  enabledIngredients,              // الخشن المفعّل هو اللي بيدخل المقارنة
  ingredients: data.ingredients,
  requirements: data.requirements,
  bounds: data.bounds,
});

cmp.status;        // 'ok' | 'infeasible' | 'missing_prices' | 'no_forage'
cmp.cost_per_day;  // تكلفة الخلطة التقليدية (موجودة بس لما status = 'ok')
cmp.names;         // خامات المقارنة بالاسم (للشفافية)
```

## القواعد المطبقة (engine_rules.json)

| القاعدة | فين في الكود |
|---|---|
| مجموع الخلطة: مجموع نسب المادة الجافة = 100% | صفّي `sum_lo` / `sum_hi` |
| كمية طازجة: كجم طازج = المادة الجافة × النسبة ÷ DM% | `metrics()` و`as_fed_kg` |
| الهدف: أقل تكلفة = مجموع (كجم طازج × السعر) | دالة الهدف في `buildModel()` |
| منتجات القطن (كسب + بذرة) ≤ 15% | `cotton_max` (الخامات 13، 14، 15) |
| مادة جافة الخلطة لا تقل عن الحد | `ration_dm_min`: Σ(x_i/DM_i) ≤ 100/الحد |
| حد أقصى لنسبة الخشن من المادة الجافة | `FORAGE_MAX_PCT` + قيد `forage_max` |
| Ca:P لا تقل عن المطلوب | `ca_p_min` |
| انتظار ولادة: بدون بيكربونات وبرسيم/دريس محدود | حدود bounds.json + تحقق في `recommendationsFor()` |
| اليوريا غير مدرجة | `UREA_NAMES` → رسالة رفض |
| DM الفعلي: تحليل المعمل بدل المرجعي | خيار `lab` في `prepare()` |
| لا يوجد حل: نعرض القيد المتعارض بدون تخفيف | `diagnose()` |
| غير مغطى: عجول <150 كجم، الطلايق، أول 3 أسابيع، إجهاد حراري، معادن صغرى | `NOT_COVERED_AR` في كل نتيجة |
| القيم التقديرية تظهر للمستخدم | `confidence` لكل خامة + تنبيه في `warnings` |
| الاحتياجات: CP و TDN حسب الفئة (NASEM لم يُنفذ) | `NEEDS_NOTE_AR` |
| سبب الفشل: متغيرات تساهل + القيد المكسور ومقداره | `diagnose()` |
| الملح والبريمكس جرعة ثابتة قابلة للتعديل | `DEFAULT_FIXED_DOSE_PCT` + خيار `fixedDoses` |
| البيكربونات اختيارية + توصية عند ارتفاع النشا/قلة الخشن | `recommendationsFor()` |
| الكالسيوم والفوسفور من إجمالي كل الخامات | قيود `ca_min/ca_max/p_min/ca_p_min` |

### طريقة تشخيص "لا يوجد حل"

1. فلتر حذف: نشيل كل قيد ليس له دخل في التعارض → تفضل أصغر مجموعة قيود متعارضة.
2. لكل قيد في المجموعة: نخففه وحده بأقل قدر والباقي صارم → مقدار الكسر المطلوب.
3. رسالة عربية فيها القيد ومقداره، **وبدون أي تخفيف تلقائي** لأي حد.
4. كمان فحص بنيوي: لو مجموع الحدود العليا للخامات المفعّلة أقل من 100%، أو مجموع
   الحدود الدنيا أكبر من 100%، بتظهر رسالة مباشرة بالسبب.

## حد أقصى للخشن (في المحرك مش في الـJSON)

قيم أحمد لكل فئة، متعمّد إنها في `src/engine/solveRation.js` (ثابت `FORAGE_MAX_PCT`) وبتنفذ
كقيد حقيقي `forage_max` وبتظهر في تقرير القيود. تنتقل لـ`requirements.json` في أي وقت لو طلب.

| الفئة | حد أقصى % من المادة الجافة |
|---|---|
| حلاب 15 لتر | 70 |
| حلاب 25 لتر | 65 |
| حلاب 35 لتر | 60 |
| جاموس حلاب | 70 |
| جاف (أكثر من 3 أسابيع) | 85 |
| انتظار ولادة | 75 |
| عجلات إحلال | 75 |
| تسمين بداية 150-250 | 55 |
| تسمين نمو 250-350 | 45 |
| تسمين تشطيب +350 | 35 |
| تسمين عجول جاموس | 50 |

## الخامتين الجديدتين (ديسمبر ٢٠٢٦)

| الخامة | DM% | CP% | TDN% | NDF% | نشا% | EE% | Ca% | P% | الثقة |
|---|---|---|---|---|---|---|---|---|---|
| شعير مجروش | 88.0 | 11.5 | 84.0 | 20.0 | 55.0 | 2.1 | 0.05 | 0.35 | متوسطة |
| كسب سمسم | 93.0 | 42.0 | 72.0 | 22.0 | 3.0 | 8.0 | 2.0 | 1.3 | متوسطة |

قيم مرجعية على أساس المادة الجافة (NRC لشعير مجروش، وجداول تركيب أعلاف لكسب السمسم)،
والثقة «متوسطة» والملاحظة مكتوبة في `ingredients.json` إنها قيم للمراجعة. الحدود في
`bounds.json` لكل الـ11 فئة (الشعير طاقة للتسمين، والسمسم بروتين بحد أقصى 8–10%).
كسب السمسم معرّف بخطورة فطرية «عالية» فيظهر له تنبيه استشاري عند الاستخدام.

## ⚠️ الأسعار

`src/data/prices.sample.json` **مش من ملفاتك** — ملفاتك الخمسة مافيهاش أسعار، والمحرك
محتاج سعر لكل كجم طازج عشان يحسب أقل تكلفة. الأرقام دي تقديرية من عندي لتشغيل
الاختبار. لازم تدخل أسعار السوق الحقيقية من الواجهة (أو تعدّل الملف) قبل أي استخدام.

## الحسابات والاشتراك (Supabase Free Tier)

### ١) الإعداد في Supabase

1. اعمل مشروع جديد على [supabase.com](https://supabase.com) (الخطة المجانية كفاية).
2. من **Project Settings → API** خد `Project URL` و`anon public key` وحطهم في `.env`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGci...
   ```
3. من **Authentication → Providers → Email** فعّل Email. لو عايز تجربة أسرع بدون تأكيد إيميل،
   اقفل **Confirm email** (وقتها الحساب بيدخل على طول بعد التسجيل).
4. من **SQL Editor** شغّل السكربت اللي تحت مرة واحدة.

### ٢) SQL الجاهز: الجدول + الحماية (RLS)

```sql
-- ── 1) جدول البروفايلات ────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  trial_used integer not null default 0,
  is_subscribed boolean not null default false,
  subscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── 2) تشغيل RLS ───────────────────────────────────────────────────────
alter table public.profiles enable row level security;

-- ── 3) المستخدم يقرأ بروفايله هو بس ─────────────────────────────────────
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- ── 4) ممنوع أي كتابة مباشرة من العميل ─────────────────────────────────
-- مفيش سياسة insert/update/delete للعميل خالص، وكمان سحبنا صلاحيات الكتابة:
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- (is_subscribed و trial_used مش ممكن يتكتبوا من المتصفح بأي شكل)

-- ── 5) إنشاء البروفايل تلقائياً عند التسجيل ────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── 6) دالة الحساب: بتسمح أو لأ، وبتحسب التجربة على السيرفر ─────────────
create or replace function public.request_calculation()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := 1;   -- ← عدد الحسابات المجانية لكل حساب
  v_used  integer;
  v_new   integer;
  v_sub   boolean;
begin
  if auth.uid() is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated',
                              'trial_used', 0, 'trial_limit', v_limit, 'subscribed', false);
  end if;

  insert into public.profiles (id, email)
  values (auth.uid(), (select email from auth.users where id = auth.uid()))
  on conflict (id) do nothing;

  select is_subscribed, trial_used into v_sub, v_used
    from public.profiles where id = auth.uid();

  if v_sub then
    return jsonb_build_object('allowed', true, 'subscribed', true,
                              'trial_used', v_used, 'trial_limit', v_limit);
  end if;

  -- العدّاد بيزيد مرة واحدة بس وذرّياً (لو التجربة خلصت مفيش زيادة)
  v_new := null;
  update public.profiles
     set trial_used = trial_used + 1, updated_at = now()
   where id = auth.uid() and is_subscribed = false and trial_used < v_limit
  returning trial_used into v_new;

  if v_new is null then
    return jsonb_build_object('allowed', false, 'reason', 'trial_exhausted',
                              'trial_used', v_used, 'trial_limit', v_limit, 'subscribed', false);
  end if;

  return jsonb_build_object('allowed', true, 'subscribed', false,
                            'trial_used', v_new, 'trial_limit', v_limit);
end;
$$;

revoke all on function public.request_calculation() from anon;
grant execute on function public.request_calculation() to authenticated;
```

### ٣) تفعيل اشتراك عميل بعد التحويل

بعد ما يبعت إيصال فودافون كاش / إنستاباي، فعّل حسابه من **SQL Editor** أو **Table Editor**:

```sql
update public.profiles
   set is_subscribed = true, subscribed_at = now()
 where email = 'customer@example.com';
```

وإلغاء الاشتراك بنفس الطريقة (`is_subscribed = false`).

### ٤) إزاي تتأكد إن الحماية شغالة

```sql
-- من SQL Editor (ده بيعمل بدور service_role اللي بيتخطى RLS، فمش مقياس):
select id, email, trial_used, is_subscribed from public.profiles;

-- من التطبيق (أو من Console في المتصفح بحساب عميل):
--   ١) قراءة بروفايل حد تاني لازم ترجع صفر صفوف.
--   ٢) أي محاولة تحديث مباشر للجدول لازم تفشل:
--      supabase.from('profiles').update({ is_subscribed: true })
--   ٣) استدعاء الدالة أكتر من الحد لازم يرجع allowed = false.
```

### ⚠️ حقيقة أمنية لازم تتقال بصراحة

- **بوابة التجربة في الواجهة (client-side) ممكن أي حد يتخطاها**: بفتح أدوات المتصفح، أو بتعديل
  النسخة المحمّلة، أو بحجب طلب `request_calculation`. ده طبيعي لأي تطبيق كل شغله في المتصفح.
- **اللي بيمنع التلاعب الحقيقي هو RLS**: مفيش أي طريق للعميل يكتب `is_subscribed` أو يصفّر
  `trial_used` — العدّاد بيزيد من دالة على السيرفر بس، والقراءة محصورة في صف صاحبه.
- يعني: حد يقدر يتخطى الشاشة ويحسب لنفسه، بس **مش** يقدر يفعّل اشتراك مجاني لنفسه، ولا يشوف
  بيانات حد تاني.
- **بوابة التجربة دي نموذج أولي (prototype)**: RLS بتحمي سجلات الحسابات، مش المحرك. الحساب نفسه
  بيحصل في المتصفح، فأي إطلاق مدفوع عايز منع حقيقي محتاج تنفيذ من السيرفر (Edge Function) —
  التطبيق دلوقتي بيحسب في المتصفح عن قصد.

### بيانات الدفع

`VITE_PAYMENT_NUMBER` و`VITE_PAYMENT_METHODS` و`VITE_CONTACT_WHATSAPP` و`VITE_SUBSCRIPTION_PRICE`
في `.env` (أو في Environment Variables على Vercel). **مفيش أي رقم مكتوب في الكود ولا في `.env.example`**:
لو `VITE_PAYMENT_NUMBER` فاضي، نافذة الاشتراك بتقول للمستخدم إن رقم الدفع هيتم توفيره من العيادة/الإدارة،
ومش بتعرض أي رقم أو رابط واتساب قابل للضغط. بيظهر رقم بس لما تحطه إنت بنفسك في الإعدادات.

## النشر على Vercel

1. ارفع المشروع على GitHub.
2. في Vercel: **New Project → Import** المستودع. الإعدادات بتتقرأ من `vercel.json`
   (Framework: Vite، Build: `npm run build`، Output: `dist`، وrewrites لكل المسارات لـ`index.html`).
3. **Environment Variables**: ضيف `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY` وبيانات الدفع.
   من غيرهم الموقع هيفتح كنسخة تجريبية مفتوحة.
4. Deploy. أي تعديل في المتغيرات محتاج Redeploy.

## المرحلة الجاية

- نقل حساب العليقة لـSupabase Edge Function لو عايز منع التجربة يتفرض من السيرفر فعلاً.
- حساب الاحتياجات من الوزن ومعدل النمو (NASEM) بدل جدول الفئة.
- الجوسيبول الحر كقيد رقمي (البيانات فيه نص مش رقم).
- نقل `FORAGE_MAX_PCT` لـ`requirements.json` لو أحمد طلب.

## آخر تحديث (ديسمبر ٢٠٢٦)

- آخر نتيجة حساب بتتحفظ في المتصفح وبتظهر تلقائياً بعد إعادة التحميل، فمش بتستهلك تجربة جديدة.
- عداد التجربة في الهيدر بيتحدّث فوراً بعد الحساب، وأي خطأ في تحديث العداد على السيرفر بيتطبع في الـConsole بالبادئة `[trial]`.
- تحليل المعمل بيتحقق من منطق القيم قبل الحساب (DM > 0 و<= 100، مفيش قيم سالبة، CP <= 100، وحدود لجرعة الملح والبريمكس).
- تفاصيل كل التعديلات وإعدادات البيئة في `UPDATE-NOTES.md`.
