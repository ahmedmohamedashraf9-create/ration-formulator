import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  ClipboardList,
  Coins,
  Download,
  FlaskConical,
  History,
  Info,
  Loader2,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Field, Notice, SectionHeading, Stat } from './ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { GOVERNORATES } from '../lib/reportMeta.js';
import {
  ANNOUNCEMENT_TYPES,
  LINK_TABS,
  PLAN_LABELS,
  PROFILE_FILTERS,
  REPORT_STATUSES,
  adminActivate,
  adminAuditLog,
  adminIsSuper,
  adminModerate,
  adminOverview,
  adminPriceInsights,
  adminProfiles,
  adminReports,
  adminSetAdmin,
  adminSetVet,
  adminUpdateAnnouncement,
  adminUpdateNote,
  downloadCsv,
  fmtDate,
  fmtDateTime,
  ingredientName,
  money,
} from '../lib/admin.js';
import { casesLabel, diseaseLabel } from '../lib/outbreakRadar.js';

const SUBTABS = [
  { id: 'overview', label: 'نظرة عامة', icon: BarChart3 },
  { id: 'users', label: 'المستخدمون والاشتراكات', icon: Users },
  { id: 'reports', label: 'بلاغات الرادار', icon: ClipboardList },
  { id: 'prices', label: 'مختبر الأسعار', icon: FlaskConical },
  { id: 'banner', label: 'إعلان الموقع', icon: Megaphone },
  { id: 'audit', label: 'سجل العمليات', icon: History },
];

const PRICE_199 = 199;
const PRICE_VET = 149;
const PRICE_YEARLY = 1800;

/* نص حالة الانتهاء: الحساب غير المشترك لا يعرض تاريخ انتهاء مستقبلي */
function expiryLabel(r) {
  const active = Boolean(r.is_subscribed) && Boolean(r.plan);
  if (!active) return 'غير مشترك';
  return r.expires_at ? `ينتهي ${fmtDate(r.expires_at)}` : 'بدون تاريخ انتهاء';
}

/* زر بتأكيد داخل الواجهة (ضغطتان) */
function ConfirmButton({ label, confirmLabel = 'تأكيد؟', onConfirm, variant = 'danger', size = 'sm', icon: Icon, disabled }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant={armed ? 'danger' : variant}
      size={size}
      icon={Icon}
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : label}
    </Button>
  );
}

export default function AdminView() {
  const [sub, setSub] = useState('overview');
  return (
    <div className="animate-rise space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold leading-tight text-forest sm:text-[30px]">الإدارة</h1>
          <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft">
            لوحة التحكم الكاملة: الاشتراكات، بلاغات الرادار، مختبر الأسعار، إعلان الموقع، وسجل العمليات. هذه الصفحة
            تظهر لحسابات الإدارة فقط، وكل عملية تُسجَّل في سجل العمليات.
          </p>
        </div>
        <Badge tone="brand" icon={ShieldCheck}>
          صلاحية إدارية
        </Badge>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1" role="tablist">
        {SUBTABS.map((t) => {
          const on = t.id === sub;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSub(t.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[9px] px-3.5 text-[12.5px] font-bold transition-colors ${
                on ? 'bg-forest text-white shadow-soft' : 'text-ink-soft hover:bg-surface hover:text-forest'
              }`}
            >
              <Icon size={14} strokeWidth={1.9} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {sub === 'overview' ? <OverviewTab /> : null}
      {sub === 'users' ? <UsersTab /> : null}
      {sub === 'reports' ? <ReportsTab /> : null}
      {sub === 'prices' ? <PricesTab /> : null}
      {sub === 'banner' ? <BannerTab /> : null}
      {sub === 'audit' ? <AuditTab /> : null}
    </div>
  );
}

/* ══ 1) نظرة عامة ══════════════════════════════════════════════════════ */
function OverviewTab() {
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    const res = await adminOverview();
    setState({ loading: false, error: res.error || null, data: res.data || null });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const d = state.data || {};
  const mrr = useMemo(() => {
    const monthly = Number(d.monthly_count) || 0;
    const yearly = Number(d.yearly_count) || 0;
    const vets = Number(d.verified_vets) || 0;
    const vetShare = Math.min(vets, monthly);
    return vetShare * PRICE_VET + Math.max(0, monthly - vetShare) * PRICE_199 + (yearly * PRICE_YEARLY) / 12;
  }, [d]);

  const top = Array.isArray(d.top_governorates) ? d.top_governorates : [];
  const maxTop = top.reduce((m, t) => Math.max(m, Number(t.count) || 0), 0) || 1;

  if (state.loading) {
    return (
      <p className="flex items-center gap-2 py-8 text-[13px] text-ink-soft">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ تحميل الأرقام…
      </p>
    );
  }
  if (state.error) return <Notice tone="danger">{state.error}</Notice>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label="إجمالي المستخدمين" value={money(d.total_users)} icon={Users} />
        <Stat label="مشتركون نشطون" value={money(d.active_subscribers)} tone="brand" icon={BadgeCheck} />
        <Stat label="جدد آخر 7 أيام" value={money(d.new_users_7d)} icon={UserCheck} />
        <Stat label="جدد آخر 30 يوماً" value={money(d.new_users_30d)} icon={UserCheck} />
        <Stat label="ينتهي خلال 7 أيام" value={money(d.expiring_7d)} tone="gold" />
        <Stat label="أطباء موثّقون" value={money(d.verified_vets)} icon={ShieldCheck} />
        <Stat label="خلطات محفوظة" value={money(d.total_saved_rations)} icon={ClipboardList} />
        <Stat label="بلاغات بانتظار المراجعة" value={money(d.pending_reports)} tone="gold" icon={Info} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <p className="text-[12.5px] font-bold text-ink">الإيراد الشهري التقريبي (MRR)</p>
          <p className="num mt-1 text-[28px] font-bold leading-none text-forest">
            <bdi dir="ltr">{money(mrr)}</bdi> <span className="text-[13px] font-semibold text-ink-soft">ج.م</span>
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft">
            تقديري فقط: شهري × <bdi dir="ltr">{PRICE_199}</bdi> ج.م (أو <bdi dir="ltr">{PRICE_VET}</bdi> لحساب طبيب
            موثّق)، والسنوي ÷ 12، ومدى الحياة غير محسوب هنا.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">شهري</p>
              <p className="num text-[16px] font-bold text-ink">{money(d.monthly_count)}</p>
            </div>
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">سنوي</p>
              <p className="num text-[16px] font-bold text-ink">{money(d.yearly_count)}</p>
            </div>
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">مدى الحياة</p>
              <p className="num text-[16px] font-bold text-ink">{money(d.lifetime_count)}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[12.5px] font-bold text-ink">أكثر المحافظات نشاطاً</p>
          {top.length ? (
            <ul className="mt-2 space-y-2">
              {top.map((t) => (
                <li key={t.governorate}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-ink">{t.governorate}</span>
                    <span className="num text-ink-soft">{money(t.count)}</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-forest/70"
                      style={{ width: `${Math.max(4, ((Number(t.count) || 0) / maxTop) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[12px] text-ink-soft">لا توجد بيانات محافظات بعد.</p>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">بلاغات معتمدة</p>
              <p className="num text-[15px] font-bold text-ink">{money(d.approved_reports)}</p>
            </div>
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">مرفوضة</p>
              <p className="num text-[15px] font-bold text-ink">{money(d.rejected_reports)}</p>
            </div>
            <div className="rounded-ctl border border-line bg-muted px-2 py-2">
              <p className="text-[11px] text-ink-soft">منتهية</p>
              <p className="num text-[15px] font-bold text-ink">{money(d.expired_count)}</p>
            </div>
          </div>
        </Card>
      </div>

      <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load}>
        تحديث الأرقام
      </Button>
    </div>
  );
}

/* ══ 2) المستخدمون والاشتراكات ══════════════════════════════════════════ */
function UsersTab() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [notes, setNotes] = useState({});
  const { user } = useAuth();
  const [canToggleAdmin, setCanToggleAdmin] = useState(false);

  useEffect(() => {
    let alive = true;
    adminIsSuper().then((res) => {
      if (alive) setCanToggleAdmin(res.data === true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminProfiles(search.trim(), filter);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      setRows([]);
      return;
    }
    setRows(Array.isArray(res.data) ? res.data : []);
  }, [search, filter]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const act = async (userId, plan, days = null) => {
    setMsg(null);
    const res = await adminActivate(userId, plan, days);
    if (res.error) {
      setMsg({ tone: 'danger', text: res.error });
      return;
    }
    setMsg({ tone: 'brand', text: 'تم تنفيذ العملية وتحديث الحساب.' });
    load();
  };

  const toggleVet = async (row) => {
    const res = await adminSetVet(row.id, !row.is_verified_vet);
    if (res.error) setMsg({ tone: 'danger', text: res.error });
    else {
      setMsg({ tone: 'brand', text: row.is_verified_vet ? 'تم إلغاء توثيق الطبيب.' : 'تم توثيق الطبيب.' });
      load();
    }
  };

  const toggleAdmin = async (row) => {
    setMsg(null);
    const res = await adminSetAdmin(row.id, !row.is_admin);
    if (res.error) {
      setMsg({ tone: 'danger', text: res.error });
      return;
    }
    setMsg({
      tone: 'brand',
      text: row.is_admin ? 'تم سحب صلاحية الإدارة من الحساب.' : 'تم منح صلاحية الإدارة للحساب.',
    });
    load();
  };

  const saveNote = async (row) => {
    const value = notes[row.id] ?? row.admin_note ?? '';
    const res = await adminUpdateNote(row.id, value);
    if (res.error) setMsg({ tone: 'danger', text: res.error });
    else setMsg({ tone: 'brand', text: 'تم حفظ الملاحظة الإدارية.' });
  };

  const exportCsv = () => {
    downloadCsv(
      `alfet-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['الإيميل', 'الخطة', 'مشترك', 'ينتهي في', 'التجربة', 'طبيب موثّق', 'أدمن', 'خلطات محفوظة', 'ملاحظة', 'تاريخ التسجيل'],
      rows.map((r) => [
        r.email || '',
        PLAN_LABELS[r.plan] || 'بدون خطة',
        r.is_subscribed ? 'نعم' : 'لا',
        r.expires_at ? fmtDate(r.expires_at) : '—',
        Number(r.trial_used) > 0 ? 'مستخدمة' : 'متاحة',
        r.is_verified_vet ? 'نعم' : 'لا',
        r.is_admin ? 'نعم' : 'لا',
        Number(r.saved_rations_count) || 0,
        r.admin_note || '',
        fmtDate(r.created_at),
      ]),
    );
  };

  return (
    <Card>
      <SectionHeading
        icon={Users}
        title="المستخدمون والاشتراكات"
        hint="بحث بالإيميل، فلترة، وتفعيل أو إلغاء الاشتراك بضغطة. كل عملية تُسجَّل في سجل العمليات."
        aside={
          <Button variant="secondary" size="sm" icon={Download} onClick={exportCsv} disabled={!rows.length}>
            تصدير CSV
          </Button>
        }
      />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-[40px] flex-1 items-center gap-2 rounded-ctl border border-line bg-surface px-3">
            <Search size={15} strokeWidth={1.9} aria-hidden="true" className="text-ink-soft" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالإيميل…"
              className="w-full bg-transparent text-[13px] text-ink outline-none"
            />
          </label>
          <div className="flex items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1">
            {PROFILE_FILTERS.map((f) => {
              const on = f.id === filter;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center rounded-[9px] px-3 text-[12px] font-bold transition-colors ${
                    on ? 'bg-forest text-white' : 'text-ink-soft hover:bg-surface hover:text-forest'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-ink-soft">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        ) : null}

        {!loading && !rows.length && !error ? (
          <p className="py-6 text-center text-[13px] text-ink-soft">لا يوجد مستخدمون مطابقون لهذا الفلتر.</p>
        ) : null}

        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-ctl border border-line bg-surface px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-bold text-ink" dir="ltr">
                    {r.email || '—'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">
                    {PLAN_LABELS[r.plan] || 'بدون خطة'}
                    {' · '}
                    {expiryLabel(r)}
                    {' · '}
                    <bdi dir="ltr">{Number(r.saved_rations_count) || 0}</bdi> خلطة
                    {' · '}سجّل {fmtDate(r.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.is_admin ? (
                    <Badge tone="brand" icon={ShieldCheck}>
                      أدمن
                    </Badge>
                  ) : null}
                  {r.is_verified_vet ? (
                    <Badge tone="gold" icon={BadgeCheck}>
                      طبيب موثّق
                    </Badge>
                  ) : null}
                  <Badge tone={r.is_subscribed ? 'brand' : 'neutral'}>
                    {r.is_subscribed ? 'مشترك' : 'غير مشترك'}
                  </Badge>
                  {Number(r.trial_used) > 0 ? <Badge tone="neutral">التجربة مستخدمة</Badge> : null}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Button variant="soft" size="sm" onClick={() => act(r.id, 'monthly')}>
                  شهري (30 يوم)
                </Button>
                <Button variant="soft" size="sm" onClick={() => act(r.id, 'yearly')}>
                  سنوي (365 يوم)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => act(r.id, 'extend', 7)}>
                  تمديد +7 أيام
                </Button>
                <Button variant="secondary" size="sm" onClick={() => act(r.id, 'reset_trial')}>
                  إعادة تجربة
                </Button>
                <Button variant="gold" size="sm" icon={BadgeCheck} onClick={() => toggleVet(r)}>
                  {r.is_verified_vet ? 'إلغاء التوثيق' : 'توثيق كطبيب'}
                </Button>
                {canToggleAdmin && r.id !== user?.id ? (
                  r.is_admin ? (
                    <ConfirmButton
                      label="إزالة أدمن"
                      confirmLabel="تأكيد الإزالة؟"
                      icon={ShieldOff}
                      onConfirm={() => toggleAdmin(r)}
                    />
                  ) : (
                    <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={() => toggleAdmin(r)}>
                      ترقية لأدمن
                    </Button>
                  )
                ) : null}
                {!r.is_admin && r.is_subscribed ? (
                  <ConfirmButton
                    label="إلغاء الاشتراك"
                    confirmLabel="تأكيد الإلغاء؟"
                    icon={X}
                    onConfirm={() => act(r.id, 'cancel')}
                  />
                ) : null}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={notes[r.id] ?? r.admin_note ?? ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                  placeholder="ملاحظة إدارية (لا تظهر للمستخدم)…"
                  className="min-h-[38px] min-w-[220px] flex-1 rounded-ctl border border-line bg-surface px-3 text-[12.5px] text-ink"
                />
                <Button variant="secondary" size="sm" onClick={() => saveNote(r)}>
                  حفظ الملاحظة
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/* ══ 3) بلاغات الرادار ══════════════════════════════════════════════════ */
function ReportsTab() {
  const [status, setStatus] = useState('pending');
  const [gov, setGov] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminReports(status, gov);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      setRows([]);
      return;
    }
    setRows(Array.isArray(res.data) ? res.data : []);
  }, [status, gov]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id, action) => {
    const res = await adminModerate(id, action);
    if (res.error) setMsg({ tone: 'danger', text: res.error });
    else {
      setMsg({
        tone: 'brand',
        text: action === 'approved' ? 'تم اعتماد البلاغ وسيظهر في الرادار العام.' : action === 'rejected' ? 'تم رفض البلاغ.' : 'تم حذف البلاغ.',
      });
      load();
    }
  };

  return (
    <Card>
      <SectionHeading
        icon={ClipboardList}
        title="بلاغات الرادار"
        hint="لا يظهر أي بلاغ للجمهور قبل الاعتماد من هنا. البلاغات تُعرض بتفاصيلها الكاملة للأدمن فقط."
        aside={
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load}>
            تحديث
          </Button>
        }
      />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 overflow-x-auto rounded-ctl border border-line bg-muted p-1">
            {REPORT_STATUSES.map((s) => {
              const on = s.id === status;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStatus(s.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center rounded-[9px] px-3 text-[12px] font-bold transition-colors ${
                    on ? 'bg-forest text-white' : 'text-ink-soft hover:bg-surface hover:text-forest'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <select
            value={gov}
            onChange={(e) => setGov(e.target.value)}
            className="min-h-[38px] rounded-ctl border border-line bg-surface px-2.5 text-[12.5px] font-semibold text-ink"
          >
            <option value="">كل المحافظات</option>
            {GOVERNORATES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-ink-soft">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        ) : null}
        {!loading && !rows.length && !error ? (
          <p className="py-6 text-center text-[13px] text-ink-soft">لا توجد بلاغات بهذه الحالة.</p>
        ) : null}

        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-ctl border border-line bg-surface px-3.5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-ink">
                    {r.governorate}
                    {r.district ? ` — ${r.district}` : ''}
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-soft">
                    {r.status_type === 'suspected_outbreak' ? diseaseLabel(r.disease_category) : 'الوضع مستقر'}
                    {r.approx_cases ? ` · ${casesLabel(r.approx_cases)}` : ''}
                    {' · '}
                    <span dir="ltr">{r.reporter_email || '—'}</span>
                  </p>
                  {r.notes ? <p className="mt-1 text-[12px] leading-relaxed text-ink">{r.notes}</p> : null}
                  <p className="mt-1 text-[11.5px] text-ink-soft">
                    {fmtDateTime(r.created_at)}
                    {r.zone_lat != null && r.zone_lng != null ? (
                      <>
                        {' · '}النطاق: <bdi dir="ltr">{Number(r.zone_lat).toFixed(2)}, {Number(r.zone_lng).toFixed(2)}</bdi>
                        {' · '}
                        <bdi dir="ltr">{Number(r.zone_radius_km) || 5}</bdi> كم
                      </>
                    ) : (
                      ' · بدون نطاق'
                    )}
                  </p>
                </div>
                <Badge
                  tone={r.moderation_status === 'approved' ? 'brand' : r.moderation_status === 'rejected' ? 'neutral' : 'gold'}
                >
                  {r.moderation_status === 'approved' ? 'معتمد' : r.moderation_status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة'}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {r.moderation_status !== 'approved' ? (
                  <Button variant="primary" size="sm" icon={BadgeCheck} onClick={() => act(r.id, 'approved')}>
                    اعتماد للنشر
                  </Button>
                ) : null}
                {r.moderation_status !== 'rejected' ? (
                  <Button variant="secondary" size="sm" icon={X} onClick={() => act(r.id, 'rejected')}>
                    رفض
                  </Button>
                ) : null}
                <ConfirmButton label="حذف" icon={Trash2} onConfirm={() => act(r.id, 'delete')} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/* ══ 4) مختبر الأسعار ═══════════════════════════════════════════════════ */
function PricesTab() {
  const [days, setDays] = useState(30);
  const [gov, setGov] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminPriceInsights(days, gov);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      setRows([]);
      return;
    }
    setRows(Array.isArray(res.data) ? res.data : []);
  }, [days, gov]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Card>
      <SectionHeading
        icon={FlaskConical}
        title="مختبر الأسعار"
        hint="هذه البيانات داخلية للأدمن فقط ولا تظهر للمستخدمين حالياً."
        aside={
          <Badge tone="gold" icon={Coins}>
            داخلي
          </Badge>
        }
      />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-ctl border border-line bg-muted p-1">
            {[
              { id: 30, label: '30 يوم' },
              { id: 90, label: '90 يوم' },
              { id: 0, label: 'الكل' },
            ].map((o) => {
              const on = o.id === days;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setDays(o.id)}
                  className={`inline-flex min-h-[34px] items-center rounded-[9px] px-3 text-[12px] font-bold transition-colors ${
                    on ? 'bg-forest text-white' : 'text-ink-soft hover:bg-surface hover:text-forest'
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          <select
            value={gov}
            onChange={(e) => setGov(e.target.value)}
            className="min-h-[38px] rounded-ctl border border-line bg-surface px-2.5 text-[12.5px] font-semibold text-ink"
          >
            <option value="">كل المحافظات</option>
            {GOVERNORATES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {error ? <Notice tone="danger">{error}</Notice> : null}
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-ink-soft">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        ) : null}
        {!loading && !rows.length && !error ? (
          <p className="py-6 text-center text-[13px] text-ink-soft">لا توجد أسعار مسجّلة في هذه الفترة.</p>
        ) : null}

        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-ink-soft">
                  <th className="px-2 py-2 text-start font-bold">الخامة</th>
                  <th className="px-2 py-2 text-start font-bold">الإدخالات</th>
                  <th className="px-2 py-2 text-start font-bold">الوسيط</th>
                  <th className="px-2 py-2 text-start font-bold">الأدنى</th>
                  <th className="px-2 py-2 text-start font-bold">الأعلى</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.ingredient_id} className="border-b border-line-soft">
                    <td className="px-2 py-2 font-semibold text-ink">{ingredientName(r.ingredient_id)}</td>
                    <td className="num px-2 py-2 text-ink-soft">
                      <bdi dir="ltr">{money(r.samples)}</bdi>
                      {Number(r.samples) < 10 ? (
                        <span className="ms-2">
                          <Badge tone="gold">عينة صغيرة — للاطلاع فقط</Badge>
                        </span>
                      ) : null}
                    </td>
                    <td className="num px-2 py-2 text-ink">
                      <bdi dir="ltr">{Number(r.median_price).toFixed(2)}</bdi>
                    </td>
                    <td className="num px-2 py-2 text-ink-soft">
                      <bdi dir="ltr">{Number(r.min_price).toFixed(2)}</bdi>
                    </td>
                    <td className="num px-2 py-2 text-ink-soft">
                      <bdi dir="ltr">{Number(r.max_price).toFixed(2)}</bdi>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <p className="text-[11.5px] leading-relaxed text-ink-soft">
          الأسعار مأخوذة من أسعار الخامات التي كتبها المستخدمون في الخلطات المحفوظة داخل الفترة المختارة، والوسيط
          (median) أقل تأثراً بالقيم الشاذة من المتوسط.
        </p>
      </div>
    </Card>
  );
}

/* ══ 5) إعلان الموقع ════════════════════════════════════════════════════ */
function BannerTab() {
  const [form, setForm] = useState({ enabled: false, text: '', type: 'info', link_tab: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      // eslint-disable-next-line no-undef
      const { supabase } = await import('../lib/supabase.js');
      if (!supabase) return;
      const { data } = await supabase.from('site_settings').select('value').eq('key', 'announcement').maybeSingle();
      if (!alive || !data?.value) return;
      const v = data.value;
      setForm({
        enabled: Boolean(v.enabled),
        text: String(v.text || ''),
        type: ['info', 'warning', 'offer'].includes(v.type) ? v.type : 'info',
        link_tab: typeof v.link_tab === 'string' ? v.link_tab : '',
      });
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const res = await adminUpdateAnnouncement(form.enabled, form.text, form.type, form.link_tab);
    setSaving(false);
    if (res.error) setMsg({ tone: 'danger', text: res.error });
    else setMsg({ tone: 'brand', text: 'تم تحديث الإعلان. سيظهر لكل الزوار فوراً بعد تحديث الصفحة.' });
  };

  return (
    <Card>
      <SectionHeading
        icon={Megaphone}
        title="إعلان الموقع"
        hint="شريط هادئ أعلى الموقع لكل الزوار، مع زر إغلاق للمستخدم. يظهر فقط عند التشغيل ويُحفظ اختيار الإغلاق على جهاز الزائر."
      />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {loading ? (
          <p className="flex items-center gap-2 py-4 text-[13px] text-ink-soft">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        ) : null}
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

        <div className="flex items-center justify-between rounded-ctl border border-line bg-muted px-3.5 py-3">
          <div>
            <p className="text-[13px] font-bold text-ink">تشغيل الإعلان</p>
            <p className="text-[11.5px] text-ink-soft">عند الإيقاف لا يظهر أي شريط للزوار.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.enabled}
            onClick={() => setForm((p) => ({ ...p, enabled: !p.enabled }))}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
              form.enabled ? 'border-agri bg-agri' : 'border-line bg-[#dbe2da]'
            }`}
          >
            <span
              className={`absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow-sm transition-all ${
                form.enabled ? 'left-[23px]' : 'left-[3px]'
              }`}
            />
          </button>
        </div>

        <Field label="نص الإعلان" htmlFor="banner-text" unit={`${form.text.length} / 300`}>
          <textarea
            id="banner-text"
            rows={3}
            maxLength={300}
            value={form.text}
            onChange={(e) => setForm((p) => ({ ...p, text: e.target.value.slice(0, 300) }))}
            className="w-full rounded-ctl border border-line bg-surface px-3 py-2 text-[13px] leading-relaxed text-ink"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="النوع" htmlFor="banner-type">
            <select
              id="banner-type"
              value={form.type}
              onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
              className="min-h-[42px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] font-semibold text-ink"
            >
              {ANNOUNCEMENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="رابط لتبويب (اختياري)" htmlFor="banner-link">
            <select
              id="banner-link"
              value={form.link_tab}
              onChange={(e) => setForm((p) => ({ ...p, link_tab: e.target.value }))}
              className="min-h-[42px] w-full rounded-ctl border border-line bg-surface px-3 text-[13px] font-semibold text-ink"
            >
              {LINK_TABS.map((t) => (
                <option key={t.id || 'none'} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="rounded-ctl border border-line bg-surface px-3.5 py-3">
          <p className="mb-1.5 text-[11.5px] font-bold text-ink-soft">معاينة</p>
          {form.text.trim() ? (
            <p className="text-[12.5px] leading-relaxed text-ink">{form.text}</p>
          ) : (
            <p className="text-[12px] text-ink-soft">لا يوجد نص بعد.</p>
          )}
        </div>

        <Button variant="primary" size="md" icon={Megaphone} onClick={save} disabled={saving}>
          {saving ? 'جارٍ الحفظ…' : 'حفظ الإعلان'}
        </Button>
      </div>
    </Card>
  );
}

/* ══ 6) سجل العمليات ════════════════════════════════════════════════════ */
function AuditTab() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminAuditLog(50);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      setRows([]);
      return;
    }
    setError(null);
    setRows(Array.isArray(res.data) ? res.data : []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Card>
      <SectionHeading
        icon={History}
        title="سجل العمليات"
        hint="آخر 50 إجراء إدارياً: من نفّذه، ماذا فعل، وعلى أي حساب أو بلاغ."
        aside={
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load}>
            تحديث
          </Button>
        }
      />
      <div className="px-4 py-4 sm:px-5">
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-[13px] text-ink-soft">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جارٍ التحميل…
          </p>
        ) : null}
        {!loading && !rows.length && !error ? (
          <p className="py-6 text-center text-[13px] text-ink-soft">لا توجد عمليات مسجّلة بعد.</p>
        ) : null}
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-ctl border border-line-soft bg-surface px-3 py-2">
              <span className="text-[12.5px] text-ink">
                <span className="font-bold">{r.action}</span>
                <span className="text-ink-soft"> · {r.target_type}</span>
                {r.details && r.details.email ? <span className="text-ink-soft"> · {r.details.email}</span> : null}
              </span>
              <span className="flex items-center gap-2 text-[11.5px] text-ink-soft">
                <span dir="ltr">{r.admin_email}</span>
                <span>{fmtDateTime(r.created_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
