import { useMemo, useState } from 'react';
import {
  CalendarRange,
  ClipboardCheck,
  Coins,
  FileText,
  FlaskConical,
  Info,
  LifeBuoy,
  LineChart,
  MessageCircle,
  MessagesSquare,
  Microscope,
  Scale,
  ShieldCheck,
  Stethoscope,
  Syringe,
  TrendingUp,
  UserRoundCheck,
  Warehouse,
} from 'lucide-react';
import { Badge, Button, Card, Notice } from './ui.jsx';

/* ── رقم الاستشارات: من متغير البيئة فقط، ولا يوجد أي رقم مكتوب في الكود ── */
const RAW_CONSULT_NUMBER = String(import.meta.env.VITE_CONSULT_WHATSAPP ?? '').trim();
/** أرقام الواتساب فقط (بدون + أو مسافات أو شرطات) */
const CONSULT_NUMBER = RAW_CONSULT_NUMBER.replace(/[^\d]/g, '');
const CONSULT_READY = CONSULT_NUMBER.length >= 8;

export const CATEGORIES = ['الكل', 'المزارع والمربين', 'المعالف والتجار', 'الأطباء البيطريين'];

/** أنماط الخدمة: شارة صغيرة على كل بطاقة */
const MODES = {
  remote: { label: 'استشارة عن بُعد', tone: 'brand' },
  report: { label: 'تحليل وتقرير', tone: 'gold' },
  follow: { label: 'متابعة دورية', tone: 'neutral' },
};

export const SERVICES = [
  {
    id: 'mix-review',
    category: 'المزارع والمربين',
    title: 'مراجعة واعتماد خلطات العلف',
    desc: 'فحص الخلطة الحالية بنداً بنداً ومطابقتها لاحتياجات الفئة، مع تصحيح ما يرفع التكلفة أو يخل بالتوازن.',
    icon: ClipboardCheck,
    mode: 'report',
  },
  {
    id: 'full-program',
    category: 'المزارع والمربين',
    title: 'تصميم برنامج تغذية كامل للدورة',
    desc: 'برنامج من بداية الدورة إلى نهايتها: الخامات، والانتقالات بين المراحل، والكميات اليومية لكل مرحلة.',
    icon: CalendarRange,
    mode: 'report',
  },
  {
    id: 'performance',
    category: 'المزارع والمربين',
    title: 'متابعة الأداء والتحويل الغذائي وإنتاج اللبن',
    desc: 'قراءة أرقام القطيع دورياً ومقارنتها بالمستهدف، وتعديل التغذية على أساس التحويل والإنتاج الفعلي.',
    icon: LineChart,
    mode: 'follow',
  },
  {
    id: 'metabolic',
    category: 'المزارع والمربين',
    title: 'برامج الوقاية من الأمراض الأيضية والفترة الانتقالية',
    desc: 'خطة تغذية الفترة الانتقالية للوقاية من الكيتوزس وحماض الكرش وحمى اللبن، قبل الولادة وبعدها.',
    icon: ShieldCheck,
    mode: 'remote',
  },
  {
    id: 'vaccination',
    category: 'المزارع والمربين',
    title: 'جدولة التحصينات وبرامج مكافحة الطفيليات',
    desc: 'جدول تحصينات ومكافحة طفيليات مرتبط بمراحل الإنتاج، مع توقيت مناسب لكل حالة في القطيع.',
    icon: Syringe,
    mode: 'follow',
  },
  {
    id: 'herd-daily',
    category: 'المزارع والمربين',
    title: 'استشارة عن بُعد لمتابعة مشاكل القطيع اليومية',
    desc: 'سؤال سريع في مشكلة يومية: انخفاض أكل، تغيّر في اللبن، أو سلوك غير معتاد — مع توجيه عملي مباشر.',
    icon: MessagesSquare,
    mode: 'remote',
  },

  {
    id: 'pricing',
    category: 'المعالف والتجار',
    title: 'مقارنة وتسعير الخامات واختيار البدائل الأرخص',
    desc: 'مقارنة الخامات المتاحة بسعر الكيلو والتركيب الغذائي، واختيار البديل الذي يعطي نفس القيمة بأقل تكلفة.',
    icon: Scale,
    mode: 'report',
  },
  {
    id: 'lab-toxins',
    category: 'المعالف والتجار',
    title: 'قراءة وتفسير تحاليل المعمل والسموم الفطرية',
    desc: 'تفسير نتائج تحليل العلف والسموم الفطرية بالأرقام، وتحديد ما يمنع الاستخدام وما يُقبل بتحفّظ.',
    icon: FlaskConical,
    mode: 'report',
  },
  {
    id: 'standard-mixes',
    category: 'المعالف والتجار',
    title: 'تصميم تركيبات علف قياسية للمعالف والقطعان',
    desc: 'تركيبات قياسية قابلة للتكرار بمواصفات ثابتة، تناسب الإنتاج الكبير وتسهّل ضبط الجودة.',
    icon: Warehouse,
    mode: 'report',
  },
  {
    id: 'storage-cost',
    category: 'المعالف والتجار',
    title: 'حساب احتياجات التخزين والتكلفة المتوقعة للدورة',
    desc: 'تقدير كميات الخامات المطلوبة للدورة وتكلفتها المتوقعة، مع ما يلزم تخزينه ومدة التخزين الآمنة.',
    icon: Coins,
    mode: 'report',
  },
  {
    id: 'feasibility',
    category: 'المعالف والتجار',
    title: 'دراسة جدوى سريعة قبل شراء شحنات التسمين أو الحلاب',
    desc: 'حساب التكلفة المتوقعة والعائد قبل الشراء، لمعرفة ما إذا كانت الشحنة تستحق السعر المطلوب.',
    icon: TrendingUp,
    mode: 'report',
  },

  {
    id: 'lp-mixes',
    category: 'الأطباء البيطريين',
    title: 'إعداد ومراجعة خلطات LP دقيقة لمزارع العملاء',
    desc: 'بناء خلطة بالبرمجة الخطية (LP) بحدود غذائية دقيقة، جاهزة للتسليم لعميلك مع مبررات كل قيد.',
    icon: Microscope,
    mode: 'report',
  },
  {
    id: 'vet-support',
    category: 'الأطباء البيطريين',
    title: 'دعم فني في تفسير تحاليل العلف والربط مع مشاكل الإنتاج',
    desc: 'ربط نتيجة التحليل بالعَرَض الحقلي: أي قيمة تفسّر انخفاض الإنتاج أو مشكلة متكررة في القطيع.',
    icon: LifeBuoy,
    mode: 'remote',
  },
  {
    id: 'client-reports',
    category: 'الأطباء البيطريين',
    title: 'تجهيز تقارير تغذية احترافية للعرض على أصحاب المزارع',
    desc: 'تقرير منظم بالخلطة والتكاليف والتحليل الغذائي، باسم المزرعة وتاريخ اليوم، جاهز للطباعة أو التصدير.',
    icon: FileText,
    mode: 'report',
  },
  {
    id: 'second-opinion',
    category: 'الأطباء البيطريين',
    title: 'رأي فني ثانٍ ومراجعة بروتوكولات التغذية في الحالات الصعبة',
    desc: 'مراجعة مستقلة لبروتوكول تغذية أو خلطة لم تُعطِ النتيجة المتوقعة، برأي ثانٍ مسبب لا مجرد تعليق.',
    icon: UserRoundCheck,
    mode: 'remote',
  },
];

/** رسالة الواتساب الجاهزة: اسم الخدمة والفئة تلقائياً */
export function whatsappLink(service) {
  const text = `السلام عليكم، أرغب في طلب خدمة «${service.title}» من فئة «${service.category}» — علفة رابح.`;
  return `https://wa.me/${CONSULT_NUMBER}?text=${encodeURIComponent(text)}`;
}

export default function ConsultView() {
  const [active, setActive] = useState('الكل');

  const counts = useMemo(() => {
    const map = { الكل: SERVICES.length };
    for (const s of SERVICES) map[s.category] = (map[s.category] || 0) + 1;
    return map;
  }, []);

  const shown = active === 'الكل' ? SERVICES : SERVICES.filter((s) => s.category === active);

  return (
    <div className="animate-rise space-y-4">
      <div>
        <h1 className="font-display text-[26px] font-extrabold leading-tight text-forest sm:text-[30px]">
          الاستشارات والخدمات البيطرية
        </h1>
        <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
          خدمات تغذية وإرشاد بيطري للمزارع والمعالف والأطباء، بإشراف علمي: د. سماح رابح — طب بيطري.
        </p>
      </div>

      {/* ── تصفية حسب الفئة ── */}
      <div
        className="flex items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1"
        role="tablist"
        aria-label="فئات الخدمات"
      >
        {CATEGORIES.map((cat) => {
          const on = cat === active;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActive(cat)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[9px] px-3.5 text-[12.5px] font-bold transition-colors ${
                on ? 'bg-forest text-white shadow-soft' : 'text-ink-soft hover:bg-surface hover:text-forest'
              }`}
            >
              {cat}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                  on ? 'bg-white/15 text-white' : 'bg-surface text-ink-soft'
                }`}
              >
                {counts[cat] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {!CONSULT_READY ? (
        <Notice tone="brand" icon={Info}>
          سيتم تفعيل الحجز المباشر قريباً. يمكنك الآن تصفّح الخدمات، وسيظهر زر الطلب فور تفعيل الرقم.
        </Notice>
      ) : null}

      {/* ── بطاقات الخدمات ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((s) => {
          const Icon = s.icon;
          const mode = MODES[s.mode];
          return (
            <Card key={s.id} className="flex flex-col p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-agri-soft text-forest ring-1 ring-agri-line">
                  <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[15px] font-extrabold leading-snug text-forest">{s.title}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">{s.category}</p>
                </div>
                <Badge tone={mode.tone} className="shrink-0 whitespace-nowrap">
                  {mode.label}
                </Badge>
              </div>

              <p className="mt-2.5 flex-1 text-[13px] leading-relaxed text-ink-soft">{s.desc}</p>

              <div className="mt-3 border-t border-line-soft pt-2.5">
                <p className="text-[11.5px] leading-relaxed text-ink-soft">يُحدد حسب حجم القطيع والاحتياج</p>
                {CONSULT_READY ? (
                  <Button
                    variant="soft"
                    size="sm"
                    icon={MessageCircle}
                    className="mt-2 w-full"
                    onClick={() => window.open(whatsappLink(s), '_blank', 'noopener,noreferrer')}
                  >
                    اطلب الخدمة عبر واتساب
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" icon={MessageCircle} className="mt-2 w-full" disabled>
                    اطلب الخدمة عبر واتساب
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="rounded-ctl border border-line bg-muted px-4 py-3">
        <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-soft">
          <Info size={15} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-80" />
          الاستشارات عن بُعد مخصصة للتغذية والإرشاد ولا تغني عن الفحص الإكلينيكي المباشر في الحالات الطارئة.
        </p>
      </div>
    </div>
  );
}
