import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Bug,
  CalendarClock,
  ClipboardList,
  CloudOff,
  Crosshair,
  Info,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  MessageCircle,
  Radar,
  RefreshCw,
  Send,
  ShieldCheck,
  Stethoscope,
  Syringe,
  ThermometerSun,
  TriangleAlert,
  UserCheck,
} from 'lucide-react';
import seasonalAlerts from '../data/seasonal_alerts.json';
import { useAuth } from '../lib/auth.jsx';
import { Badge, Button, Card, Field, Notice, SectionHeading } from './ui.jsx';
import {
  APPROX_CASES,
  CONSULT_READY,
  DISEASES,
  GOVERNORATES,
  MODERATION_LABELS,
  MONTHS,
  SEASON_LABELS,
  casesLabel,
  diseaseLabel,
  fetchApprovedAlerts,
  fetchMyReports,
  fetchVetStatus,
  haversineKm,
  monthName,
  roundCoord,
  submitOutbreakReport,
  whatsappLink,
} from '../lib/outbreakRadar.js';

const RadarMap = lazy(() => import('./RadarMap.jsx'));

/* حاجز أخطاء للخريطة: أي عطل في الخريطة لا يُسقِط بقية الصفحة */
class MapBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    /* يُعرض البديل الهادئ بدل الشاشة البيضاء */
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const LEVELS = {
  warning: { label: 'تنبيه وقائي', tone: 'warn' },
  info: { label: 'معلومة وقائية', tone: 'brand' },
};

const VET_PACKAGE_TEXT =
  'باقة الأطباء البيطريين (المساهمون في الرادار الوقائي): اشتراك مخفّض 149 ج.م شهرياً أو 1,200 ج.م سنوياً بدلاً من السعر العادي، مقابل تحديث شهري بسيط لحالة منطقتك الوبائية (مستقر أو اشتباه مرض) بسرّية تامة.';

const VET_WA_TEXT =
  'السلام عليكم، أرغب في تفعيل باقة الأطباء البيطريين الموثّقين والمشاركة في الرادار الوقائي — علفة رابح.';

const CONSULT_WA_TEXT = 'السلام عليكم، أرغب في استشارة وقائية لقطيعي بحسب التقويم الوقائي الموسمي — علفة رابح.';

const fmtDate = (value) => {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));
  } catch {
    return '—';
  }
};

const fmtKm = (km) => (km < 10 ? km.toFixed(1) : String(Math.round(km)));

/* ══════════════════════════════════════════════════════════════════════ */
export default function RadarCalendarView() {
  const { user } = useAuth();
  const currentMonth = new Date().getMonth() + 1;

  const [month, setMonth] = useState(currentMonth);
  const [showAll, setShowAll] = useState(false);
  const monthsRow = useRef(null);

  /* ── الرادار ── */
  const [radar, setRadar] = useState({ state: 'loading', rows: [] });
  const [govFilter, setGovFilter] = useState('الكل');
  const [myLoc, setMyLoc] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locMsg, setLocMsg] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);

  /* ── الطبيب ── */
  const [verified, setVerified] = useState(false);
  const [vetBusy, setVetBusy] = useState(false);
  const [myReports, setMyReports] = useState([]);
  const [form, setForm] = useState({
    governorate: '',
    district: '',
    statusType: 'stable',
    diseaseCategory: '',
    approxCases: '',
    notes: '',
  });
  const [zone, setZone] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsMsg, setGpsMsg] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState(null);

  const loadRadar = useCallback(() => {
    let alive = true;
    setRadar((prev) => ({ ...prev, state: prev.rows.length ? prev.state : 'loading' }));
    fetchApprovedAlerts(30).then((res) => {
      if (alive) setRadar(res);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => loadRadar(), [loadRadar]);

  useEffect(() => {
    let alive = true;
    if (!user) {
      setVerified(false);
      setMyReports([]);
      return undefined;
    }
    setVetBusy(true);
    fetchVetStatus(user.id).then(async (ok) => {
      if (!alive) return;
      setVerified(ok);
      if (ok) {
        const rows = await fetchMyReports(user.id);
        if (alive) setMyReports(rows);
      }
      if (alive) setVetBusy(false);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  const monthAlerts = useMemo(() => seasonalAlerts.filter((a) => a.months.includes(month)), [month]);

  // الشهر المختار يبقى ظاهراً في شريط الأشهر حتى لو كان آخر السنة على الموبايل
  useEffect(() => {
    const row = monthsRow.current;
    if (!row) return;
    const active = row.querySelector('[data-active="true"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }, [month, showAll]);

  const seasonGroups = useMemo(() => {
    const order = ['winter', 'spring', 'summer', 'autumn'];
    return order.map((season) => ({
      season,
      alerts: seasonalAlerts.filter((a) => a.season === season),
    }));
  }, []);

  const visibleRows = useMemo(() => {
    let rows = radar.rows.filter((r) => govFilter === 'الكل' || r.governorate === govFilter);
    if (myLoc) {
      rows = rows
        .map((r) => ({
          ...r,
          distance:
            r.zone_lat != null && r.zone_lng != null
              ? haversineKm(myLoc.lat, myLoc.lng, Number(r.zone_lat), Number(r.zone_lng))
              : null,
        }))
        .sort((a, b) => {
          if (a.distance == null && b.distance == null) return 0;
          if (a.distance == null) return 1;
          if (b.distance == null) return -1;
          return a.distance - b.distance;
        });
    }
    return rows;
  }, [radar.rows, govFilter, myLoc]);

  const mapZones = useMemo(
    () =>
      visibleRows
        .filter((r) => r.zone_lat != null && r.zone_lng != null)
        .map((r, idx) => ({
          lat: Number(r.zone_lat),
          lng: Number(r.zone_lng),
          radiusKm: Number(r.zone_radius_km) || 5,
          label: `${r.governorate}${r.district ? ` — ${r.district}` : ''}`,
          detail: `${diseaseLabel(r.disease_category)} · ${Number(r.report_count) || 1} بلاغ معتمد`,
          key: `${r.governorate}-${r.district || 'x'}-${r.zone_lat}-${r.zone_lng}-${idx}`,
        })),
    [visibleRows],
  );

  const locate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocMsg('المتصفح لا يدعم تحديد الموقع. يمكنك متابعة التنبيهات بدون ترتيب بالمسافة.');
      return;
    }
    setLocBusy(true);
    setLocMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMyLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocBusy(false);
        setLocMsg('تم حساب المسافات على جهازك فقط، ولم يُرسل موقعك إلى أي سيرفر.');
      },
      () => {
        setLocBusy(false);
        setLocMsg('لم يسمح المتصفح بالوصول إلى موقعك. يمكنك متابعة التنبيهات بدون ترتيب بالمسافة.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  };

  const readZone = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsMsg('المتصفح لا يدعم تحديد الموقع. اختر المحافظة والمركز يدوياً.');
      return;
    }
    setGpsBusy(true);
    setGpsMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setZone({ lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) });
        setGpsBusy(false);
        setGpsMsg('سيتم تسجيل النطاق التقريبي فقط (حوالي 5 كم) بدون عنوان دقيق.');
      },
      () => {
        setGpsBusy(false);
        setGpsMsg('لم يسمح المتصفح بالوصول إلى الموقع. اختر المحافظة والمركز يدوياً.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const send = async () => {
    setSending(true);
    setSendMsg(null);
    const res = await submitOutbreakReport(user?.id, {
      ...form,
      zoneLat: zone?.lat ?? null,
      zoneLng: zone?.lng ?? null,
      zoneRadiusKm: 5,
    });
    setSending(false);
    if (res.error === 'service_unavailable') {
      setSendMsg({ tone: 'neutral', text: 'خدمة الرادار قيد التفعيل حالياً. يمكنك إرسال التحديث لاحقاً أو عبر واتساب.' });
      return;
    }
    if (res.error) {
      setSendMsg({ tone: 'danger', text: res.error });
      return;
    }
    setSendMsg({ tone: 'brand', text: 'تم إرسال التحديث للمراجعة. لن يظهر للجميع إلا بعد اعتماد الإدارة.' });
    setForm((prev) => ({ ...prev, statusType: 'stable', diseaseCategory: '', approxCases: '', notes: '' }));
    const rows = await fetchMyReports(user.id);
    setMyReports(rows);
  };

  const suspected = form.statusType === 'suspected_outbreak';

  return (
    <div className="animate-rise space-y-4">
      <div>
        <h1 className="font-display text-[26px] font-extrabold leading-tight text-forest sm:text-[30px]">
          الرادار والتقويم الوقائي
        </h1>
        <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
          تقويم وقائي موسمي لمزارع الأبقار والجاموس في مصر، مع رادار وبائي مجهول الهوية يعتمد على تحديثات الأطباء
          البيطريين الموثّقين بعد مراجعة الإدارة.
        </p>
      </div>

      {/* ══ التقويم الوقائي الموسمي ═════════════════════════════════════ */}
      <Card>
        <SectionHeading
          icon={CalendarClock}
          title="التقويم الوقائي الموسمي"
          hint={`تنبيهات الشهر الحالي (${monthName(currentMonth)}) تظهر أولاً، ويمكنك استعراض أي شهر أو السنة كاملة.`}
          aside={
            <Badge tone="gold" icon={CalendarClock}>
              {monthName(currentMonth)}
            </Badge>
          }
        />

        <div className="space-y-4 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              ref={monthsRow}
              className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1"
              role="tablist"
              aria-label="أشهر السنة"
            >
              {MONTHS.map((m) => {
                const on = m.n === month && !showAll;
                const isCurrent = m.n === currentMonth;
                return (
                  <button
                    key={m.n}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    data-active={on ? 'true' : 'false'}
                    onClick={() => {
                      setMonth(m.n);
                      setShowAll(false);
                    }}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[9px] px-3 text-[12.5px] font-bold transition-colors ${
                      on ? 'bg-forest text-white shadow-soft' : 'text-ink-soft hover:bg-surface hover:text-forest'
                    }`}
                  >
                    {m.name}
                    {isCurrent ? (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-gold' : 'bg-gold-deep'}`}
                        aria-label="الشهر الحالي"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <Button
              variant={showAll ? 'primary' : 'secondary'}
              size="sm"
              icon={showAll ? CalendarClock : ClipboardList}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'عرض الشهر المحدد فقط' : 'عرض كل تنبيهات السنة'}
            </Button>
          </div>

          {showAll ? (
            <div className="space-y-5">
              {seasonGroups.map((group) => (
                <div key={group.season} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                    <h3 className="text-[14px] font-bold text-ink">فصل {SEASON_LABELS[group.season]}</h3>
                    <span className="text-[11.5px] font-semibold text-ink-soft">
                      {group.alerts.length} تنبيه
                    </span>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {group.alerts.map((alert) => (
                      <AlertCard key={alert.id} alert={alert} highlight={alert.months.includes(currentMonth)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {monthAlerts.map((alert) => (
                <AlertCard key={alert.id} alert={alert} highlight={alert.months.includes(currentMonth)} />
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* ══ الرادار الوبائي المعتمد ═════════════════════════════════════ */}
      <Card>
        <SectionHeading
          icon={Radar}
          title="التنبيهات الوبائية المعتمدة (آخر 30 يوماً)"
          hint="تجميع مجهول الهوية: المحافظة والمركز ونوع الاشتباه وعدد البلاغات فقط، بدون أي اسم مزرعة أو صاحبها أو رقم هاتف."
          aside={
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadRadar} aria-label="تحديث التنبيهات">
              تحديث
            </Button>
          }
        />

        <div className="space-y-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <MapPin size={14} strokeWidth={1.9} aria-hidden="true" className="text-ink-soft" />
              المحافظة
              <select
                value={govFilter}
                onChange={(e) => setGovFilter(e.target.value)}
                className="min-h-[38px] rounded-ctl border border-line bg-surface px-2.5 text-[12.5px] font-semibold text-ink"
              >
                <option value="الكل">الكل</option>
                {GOVERNORATES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            {!visibleRows.length ? null : myLoc ? (
              <Button
                variant="secondary"
                size="sm"
                icon={Crosshair}
                onClick={() => {
                  setMyLoc(null);
                  setLocMsg(null);
                  setMapOpen(false);
                }}
              >
                إلغاء الترتيب بالمسافة
              </Button>
            ) : (
              <Button variant="soft" size="sm" icon={LocateFixed} onClick={locate} disabled={locBusy}>
                {locBusy ? 'جارٍ تحديد موقعك…' : 'احسب المسافة من موقعي'}
              </Button>
            )}

            {mapZones.length ? (
              <Button
                variant={mapOpen ? 'secondary' : 'ghost'}
                size="sm"
                icon={MapPin}
                onClick={() => setMapOpen((v) => !v)}
                disabled={typeof navigator !== 'undefined' && navigator.onLine === false}
              >
                {mapOpen ? 'إخفاء الخريطة' : 'اعرض النطاقات على الخريطة'}
              </Button>
            ) : null}
          </div>

          {locMsg ? (
            <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-soft">
              <Info size={14} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-80" />
              {locMsg}
            </p>
          ) : null}

          {radar.state === 'loading' ? (
            <p className="flex items-center gap-2 py-6 text-[13px] text-ink-soft">
              <Loader2 size={16} strokeWidth={2} className="animate-spin" aria-hidden="true" />
              جارٍ تحميل التنبيهات المعتمدة…
            </p>
          ) : visibleRows.length ? (
            <ul className="space-y-2">
              {visibleRows.map((row, idx) => (
                <li
                  key={`${row.governorate}-${row.district || 'x'}-${row.disease_category || 'x'}-${row.zone_lat || 0}-${idx}`}
                  className="rounded-ctl border border-line bg-surface px-3.5 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warn-soft text-warn-ink ring-1 ring-warn-line">
                        <Activity size={15} strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold leading-snug text-ink">
                          {row.governorate}
                          {row.district ? <span className="text-ink-soft"> — {row.district}</span> : null}
                        </p>
                        <p className="text-[12px] text-ink-soft">{diseaseLabel(row.disease_category)}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="warn">
                        <bdi dir="ltr">{Number(row.report_count) || 1}</bdi> بلاغ معتمد
                      </Badge>
                      {row.distance != null ? (
                        <Badge tone="brand">
                          على بُعد نحو <bdi dir="ltr">{fmtKm(row.distance)}</bdi> كم
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-ink-soft">
                    آخر بلاغ معتمد: <bdi>{fmtDate(row.latest_report_date)}</bdi>
                    {row.zone_lat != null && row.zone_lng != null ? (
                      <>
                        {' · '}نطاق تقريبي نصف قطره <bdi dir="ltr">{Number(row.zone_radius_km) || 5}</bdi> كم
                      </>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          ) : radar.state === 'empty' ? (
            /* الحالة الأولى: الاستعلام نجح ولا توجد بلاغات معتمدة */
            <div className="rounded-ctl border border-agri-line bg-agri-soft px-4 py-5">
              <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-forest">
                <ShieldCheck size={16} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>
                  لا توجد تنبيهات وبائية معتمدة مسجّلة حالياً خلال آخر 30 يوماً. يُنصح بالالتزام بالتقويم الوقائي
                  الموسمي أعلاه.
                </span>
              </p>
            </div>
          ) : (
            /* الحالة الثانية: تعذّر الحصول على البيانات — ليست «لا توجد أوبئة» */
            <div className="rounded-ctl border border-warn-line bg-warn-soft px-4 py-5">
              <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-warn-ink">
                <CloudOff size={16} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>
                  {radar.state === 'missing'
                    ? 'بيانات الرادار الوبائي غير متاحة الآن لأن الخدمة قيد التفعيل. عدم ظهور التنبيهات في هذه اللحظة لا يعني عدم وجود أمراض، والحالة غير معروفة حالياً.'
                    : 'تعذّر تحميل بيانات الرادار الوبائي الآن. عدم ظهور التنبيهات في هذه اللحظة لا يعني عدم وجود أمراض، والحالة غير معروفة حالياً.'}
                </span>
              </p>
              <p className="mt-2 ps-7 text-[11.5px] leading-relaxed text-warn-ink/80">
                يُنصح بالالتزام بالتقويم الوقائي الموسمي أعلاه، وستُعاد المحاولة تلقائياً عند تحديث الصفحة أو بالضغط
                على «تحديث».
              </p>
            </div>
          )}

          {mapOpen && mapZones.length ? (
            <div className="space-y-2">
              <MapBoundary
                fallback={
                  <p className="rounded-ctl border border-line bg-muted px-3.5 py-3 text-[12px] leading-relaxed text-ink-soft">
                    تعذّر عرض الخريطة الآن. التنبيهات نفسها معروضة في القائمة أعلاه، ويمكنك متابعتها بدون الخريطة.
                  </p>
                }
              >
                <Suspense
                  fallback={
                    <p className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                      <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden="true" />
                      جارٍ تحميل الخريطة…
                    </p>
                  }
                >
                  <RadarMap zones={mapZones} />
                </Suspense>
              </MapBoundary>
              <p className="text-[11.5px] leading-relaxed text-ink-soft">
                الدوائر تمثّل نطاقات تقريبية نصف قطرها 5 كم حول إحداثيات مقرَّبة لمنزلتين عشريتين، وليست مواقع
                مزارع. الخريطة من OpenStreetMap وتحتاج اتصالاً بالإنترنت.
              </p>
            </div>
          ) : null}
        </div>
      </Card>

      {/* ══ مساهمة الأطباء ══════════════════════════════════════════════ */}
      <Card>
        <SectionHeading
          icon={Stethoscope}
          title="مساهمة الأطباء البيطريين الموثّقين"
          hint="الرادار يعمل بتحديث شهري بسيط من أطباء موثّقين، وكل بلاغ يُراجع ويُعتمد قبل ظهوره."
          aside={
            verified ? (
              <Badge tone="brand" icon={BadgeCheck}>
                حساب موثّق
              </Badge>
            ) : null
          }
        />

        <div className="space-y-3 px-4 py-4 sm:px-5">
          {!user || !verified ? (
            <>
              <div className="rounded-ctl border border-gold-line bg-gold-soft px-4 py-4">
                <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-gold-deep">
                  <Stethoscope size={16} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span>
                    <bdi>{VET_PACKAGE_TEXT}</bdi>
                  </span>
                </p>
                <div className="mt-3">
                  {CONSULT_READY ? (
                    <Button
                      variant="gold"
                      size="sm"
                      icon={MessageCircle}
                      onClick={() => window.open(whatsappLink(VET_WA_TEXT), '_blank', 'noopener,noreferrer')}
                    >
                      قدّم كطبيب بيطري عبر واتساب
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" icon={MessageCircle} disabled>
                      قدّم كطبيب بيطري عبر واتساب
                    </Button>
                  )}
                </div>
              </div>
              <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-soft">
                <Info size={14} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-80" />
                {!user
                  ? 'لديك حساب طبيب موثّق؟ سجّل الدخول من أعلى الصفحة ليظهر نموذج التحديث الشهري.'
                  : vetBusy
                    ? 'جارٍ التحقق من توثيق الحساب…'
                    : 'حسابك مسجّل لكنه غير موثّق كطبيب بيطري بعد. اطلب التفعيل عبر واتساب وسيظهر نموذج التحديث بعد التوثيق.'}
              </p>
            </>
          ) : (
            <>
              <Notice tone="brand" icon={Lock}>
                تحديث واحد شهرياً يكفي. لا تكتب اسم المزرعة أو صاحبها أو أي رقم هاتف، والموقع يُسجَّل كنطاق تقريبي
                فقط.
              </Notice>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="المحافظة" htmlFor="radar-gov">
                  <select
                    id="radar-gov"
                    value={form.governorate}
                    onChange={(e) => setForm((p) => ({ ...p, governorate: e.target.value }))}
                    className="min-h-[44px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] font-semibold text-ink"
                  >
                    <option value="">اختر المحافظة</option>
                    {GOVERNORATES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label="المركز / المنطقة تقريباً (اختياري)"
                  htmlFor="radar-district"
                  hint="لا تكتب اسم المزرعة أو صاحبها."
                >
                  <input
                    id="radar-district"
                    type="text"
                    maxLength={80}
                    value={form.district}
                    onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))}
                    placeholder="مثال: مركز طنطا"
                    className="min-h-[44px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] text-ink"
                  />
                </Field>
              </div>

              <div>
                <p className="mb-1.5 text-[12.5px] font-semibold text-ink">حالة المنطقة هذا الشهر</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'stable', label: 'الوضع مستقر — لا توجد أوبئة ملحوظة' },
                    { id: 'suspected_outbreak', label: 'يوجد اشتباه مرض' },
                  ].map((opt) => {
                    const on = form.statusType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setForm((p) => ({ ...p, statusType: opt.id }))}
                        className={`inline-flex min-h-[42px] items-center gap-2 rounded-ctl border px-3.5 text-[12.5px] font-semibold transition-colors ${
                          on
                            ? opt.id === 'suspected_outbreak'
                              ? 'border-warn-line bg-warn-soft text-warn-ink'
                              : 'border-agri-line bg-agri-soft text-forest'
                            : 'border-line bg-surface text-ink-soft hover:text-ink'
                        }`}
                      >
                        {opt.id === 'suspected_outbreak' ? (
                          <TriangleAlert size={14} strokeWidth={1.9} aria-hidden="true" />
                        ) : (
                          <ShieldCheck size={14} strokeWidth={1.9} aria-hidden="true" />
                        )}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {suspected ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="نوع الاشتباه" htmlFor="radar-disease">
                    <select
                      id="radar-disease"
                      value={form.diseaseCategory}
                      onChange={(e) => setForm((p) => ({ ...p, diseaseCategory: e.target.value }))}
                      className="min-h-[44px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] font-semibold text-ink"
                    >
                      <option value="">اختر نوع الاشتباه</option>
                      {DISEASES.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="عدد الحالات التقريبي" htmlFor="radar-cases">
                    <select
                      id="radar-cases"
                      value={form.approxCases}
                      onChange={(e) => setForm((p) => ({ ...p, approxCases: e.target.value }))}
                      className="min-h-[44px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] font-semibold text-ink"
                    >
                      <option value="">اختر النطاق</option>
                      {APPROX_CASES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : null}

              <Field
                label="ملاحظة مختصرة (اختياري)"
                htmlFor="radar-notes"
                unit={<bdi dir="ltr">{form.notes.length} / 300</bdi>}
                hint="بدون أسماء مزارع أو أشخاص."
              >
                <textarea
                  id="radar-notes"
                  rows={2}
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value.slice(0, 300) }))}
                  className="w-full rounded-ctl border border-line bg-surface px-3 py-2 text-[13px] leading-relaxed text-ink"
                />
              </Field>

              <div className="rounded-ctl border border-line bg-muted px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="soft"
                    size="sm"
                    icon={gpsBusy ? Loader2 : LocateFixed}
                    onClick={readZone}
                    disabled={gpsBusy}
                  >
                    {gpsBusy ? 'جارٍ قراءة الموقع…' : 'تحديد موقع النطاق تلقائياً (GPS)'}
                  </Button>
                  {zone ? (
                    <Badge tone="brand" icon={MapPin}>
                      تم تسجيل نطاق تقريبي (نحو <bdi dir="ltr">5</bdi> كم)
                    </Badge>
                  ) : (
                    <Badge tone="neutral">بدون نطاق جغرافي</Badge>
                  )}
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft">
                  {gpsMsg ||
                    'سيتم تسجيل النطاق التقريبي فقط (حوالي 5 كم) بدون عنوان دقيق، والإحداثيات تُقرَّب لمنزلتين عشريتين قبل الحفظ.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="md"
                  icon={sending ? Loader2 : Send}
                  onClick={send}
                  disabled={sending || !form.governorate || (suspected && !form.diseaseCategory)}
                >
                  {sending ? 'جارٍ الإرسال…' : 'إرسال التحديث للمراجعة'}
                </Button>
                <span className="text-[11.5px] text-ink-soft">يظهر للجميع بعد اعتماد الإدارة فقط.</span>
              </div>

              {sendMsg ? <Notice tone={sendMsg.tone}>{sendMsg.text}</Notice> : null}

              <div className="border-t border-line-soft pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-ink">
                  <ClipboardList size={14} strokeWidth={1.9} aria-hidden="true" className="text-ink-soft" />
                  آخر تحديثاتك وحالتها
                </p>
                {myReports.length ? (
                  <ul className="space-y-1.5">
                    {myReports.map((r) => {
                      const st = MODERATION_LABELS[r.moderation_status] || MODERATION_LABELS.pending;
                      return (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-ctl border border-line-soft bg-surface px-3 py-2"
                        >
                          <span className="text-[12.5px] text-ink">
                            {r.governorate}
                            {r.district ? ` — ${r.district}` : ''}
                            {' · '}
                            {r.status_type === 'suspected_outbreak'
                              ? diseaseLabel(r.disease_category)
                              : 'الوضع مستقر'}
                            {r.approx_cases ? ` · ${casesLabel(r.approx_cases)}` : ''}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="text-[11px] text-ink-soft">{fmtDate(r.created_at)}</span>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[12px] text-ink-soft">لم ترسل أي تحديث بعد.</p>
                )}
              </div>
            </>
          )}
        </div>
      </Card>

      <div className="rounded-ctl border border-line bg-muted px-4 py-3">
        <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-soft">
          <Info size={15} strokeWidth={1.9} aria-hidden="true" className="mt-0.5 shrink-0 opacity-80" />
          هذا الدليل للتوعية والوقاية العامة ولا يغني عن الفحص الإكلينيكي المباشر أو تعليمات الهيئة العامة للخدمات
          البيطرية. خصوصية المزارع خط أحمر: لا أسماء مزارع، ولا أرقام هواتف، ولا إحداثيات دقيقة.
        </p>
      </div>
    </div>
  );
}

/* ══ بطاقة تنبيه موسمي ═════════════════════════════════════════════════ */
function AlertCard({ alert, highlight }) {
  const level = LEVELS[alert.level] || LEVELS.info;
  const wa = whatsappLink(`${CONSULT_WA_TEXT} (${alert.title})`);
  return (
    <div
      className={`flex flex-col rounded-ctl border px-4 py-3.5 ${
        highlight ? 'border-gold-line bg-gold-soft/40' : 'border-line bg-surface'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
              alert.level === 'warning'
                ? 'bg-warn-soft text-warn-ink ring-warn-line'
                : 'bg-agri-soft text-forest ring-agri-line'
            }`}
          >
            {alert.level === 'warning' ? (
              <TriangleAlert size={16} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <Info size={16} strokeWidth={1.9} aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-display text-[15px] font-extrabold leading-snug text-forest">{alert.title}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
              {alert.months.map((m) => monthName(m)).join(' · ')}
            </p>
          </div>
        </div>
        <Badge tone={level.tone} className="shrink-0 whitespace-nowrap">
          {level.label}
        </Badge>
      </div>

      <div className="mt-2.5 space-y-2.5">
        <div>
          <p className="mb-1 text-[11.5px] font-bold text-ink">أهم المخاطر في هذه الفترة</p>
          <ul className="space-y-1">
            {alert.risks.map((risk) => (
              <li key={risk} className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gold" aria-hidden="true" />
                <span>{risk}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-1 text-[11.5px] font-bold text-ink">خطوات وقائية عملية</p>
          <ol className="space-y-1">
            {alert.steps.map((step, idx) => (
              <li key={step} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                <span className="num mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-agri-soft text-[10.5px] font-bold text-forest ring-1 ring-inset ring-agri-line">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <p className="mt-2.5 border-t border-line-soft pt-2 text-[11px] leading-relaxed text-ink-soft">{alert.note}</p>

      <div className="mt-2">
        {wa ? (
          <Button
            variant="soft"
            size="sm"
            icon={MessageCircle}
            className="w-full"
            onClick={() => window.open(wa, '_blank', 'noopener,noreferrer')}
          >
            اطلب استشارة وقائية عبر واتساب
          </Button>
        ) : (
          <Button variant="secondary" size="sm" icon={MessageCircle} className="w-full" disabled>
            اطلب استشارة وقائية عبر واتساب
          </Button>
        )}
      </div>
    </div>
  );
}
